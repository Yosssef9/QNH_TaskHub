import {
  AlertTriangle,
  CalendarDays,
  CalendarPlus2,
  CheckCircle2,
  FileText,
  Loader2,
  Maximize2,
  Minimize2,
  Paperclip,
  Sparkles,
  UserRound,
  UsersRound,
  Video,
  Building2,
  X,
} from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import { useTranslation } from 'react-i18next'

import { ConfirmModal } from '@/components/shared/ConfirmModal'
import { InputField, TextareaField } from '@/components/shared/Input'
import {
  SearchableMultiSelect,
  type SearchableSelectOption,
} from '@/components/shared/SearchableMultiSelect'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useCurrentUser } from '@/features/auth/hooks/use-current-user'
import { cn } from '@/lib/cn'
import { toApiClientError } from '@/lib/api-error'
import { describeProtectedParticipant, meetingMutationErrorMessage } from '../meeting-edit-restrictions'
import {
  formatClockTime,
  formatRiyadhDateInput,
  formatRiyadhTimeInput,
  riyadhLocalDateTimeToUtcIso,
} from '@/lib/date-time'

import { useActiveMeetingRooms } from '../hooks/use-meeting-rooms'
import {
  useCreateDirectMeeting,
  useUpdateHistoricalMeeting,
  useHistoricalMeetingEditDependencies,
  useCreateMeetingRequest,
  useMeetingAvailability,
  useMeetingParticipantAvailability,
  useMeetingParticipants,
  useMeetingTemplates,
  useUploadMeetingAttachment,
  meetingsQueryKey,
} from '../hooks/use-meetings'
import {
  MEETING_ATTACHMENT_EXTENSIONS,
  MEETING_ATTACHMENT_MAX_COUNT,
  formatMeetingAttachmentBytes,
  validateMeetingAttachmentFile,
} from '../meeting-attachment-policy'
import type {
  MeetingAvailabilityInput,
  MeetingDetail,
  MeetingMode,
  MeetingParticipant,
  MeetingTemplate,
} from '../types/meeting.types'
import { buildParticipantAvailabilityInput } from '../meeting-participant-availability'
import { canOrganizeRoomMeetings, canOrganizeZoomMeetings, canCoordinateMeetings } from '../meeting-access'
import { isValidZoomJoinUrl } from '../meeting-online-location'
import {
  MeetingAgendaEditor,
  type MeetingAgendaDraftItem,
} from './MeetingAgendaEditor'
import { MeetingParticipantPicker } from './MeetingParticipantPicker'
import { MeetingParticipantConflictNotice } from './MeetingParticipantConflictNotice'
import { ZoomMeetingSchedulePanel } from './ZoomMeetingSchedulePanel'
import {
  MeetingSchedulePicker,
  type MeetingScheduleFocusField,
  type MeetingScheduleSelectionState,
  type MeetingScheduleValidationErrors,
} from './MeetingSchedulePicker'

type MeetingEditorFocusMode = 'NONE' | 'DETAILS' | 'SCHEDULE'

interface MeetingEditorValidationErrors extends MeetingScheduleValidationErrors {
  title?: string
  attendees?: string
  onlineJoinUrl?: string
}

export interface MeetingEditorInitialSchedule {
  date: string
  startTime: string
  endTime: string
  roomId?: number | null
}

export interface MeetingEditorInitialValues {
  title: string
  description?: string | null
  durationMinutes: number
  meetingMode?: MeetingMode
  roomId?: number | null
  onlineJoinUrl?: string | null
  organizerAttending?: boolean
  attendees: MeetingParticipant[]
  followUpOfMeetingId?: number | null
  scheduleStartsUnselected?: boolean
}

interface MeetingEditorDialogProps {
  open: boolean
  mode: 'REQUEST' | 'DIRECT'
  presentation?: 'modal' | 'drawer'
  heading?: string
  description?: string
  template?: MeetingTemplate | null
  initialSchedule?: MeetingEditorInitialSchedule | null
  initialValues?: MeetingEditorInitialValues | null | undefined
  editMeeting?: MeetingDetail | null
  onOpenChange: (open: boolean) => void
}

const QUARTER_HOUR_MS = 15 * 60 * 1000
const DAY_MINUTES = 24 * 60

function addMinutes(time: string, minutes: number): string {
  const [hoursText, minutesText] = time.split(':')
  const hours = Number(hoursText ?? 0)
  const currentMinutes = Number(minutesText ?? 0)
  const total = Math.min(23 * 60 + 59, hours * 60 + currentMinutes + minutes)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

function defaultMeetingSchedule(durationMinutes: number): MeetingEditorInitialSchedule {
  let nextStartMs = (Math.floor(Date.now() / QUARTER_HOUR_MS) + 1) * QUARTER_HOUR_MS
  let date = formatRiyadhDateInput(nextStartMs)
  let startTime = formatRiyadhTimeInput(nextStartMs)
  const startMinutes = Number(startTime.slice(0, 2)) * 60 + Number(startTime.slice(3, 5))

  if (startMinutes + durationMinutes >= DAY_MINUTES) {
    nextStartMs += 24 * 60 * 60 * 1000
    date = formatRiyadhDateInput(nextStartMs)
    startTime = '09:00'
  }

  return {
    date,
    startTime,
    endTime: addMinutes(startTime, durationMinutes),
  }
}

function usableInitialSchedule(
  initialSchedule: MeetingEditorInitialSchedule | null,
): MeetingEditorInitialSchedule | null {
  if (!initialSchedule) return null

  try {
    const startMinutes =
      Number(initialSchedule.startTime.slice(0, 2)) * 60 +
      Number(initialSchedule.startTime.slice(3, 5))
    const endMinutes =
      Number(initialSchedule.endTime.slice(0, 2)) * 60 +
      Number(initialSchedule.endTime.slice(3, 5))
    const startAtUtc = riyadhLocalDateTimeToUtcIso(initialSchedule.date, initialSchedule.startTime)

    if (
      startMinutes % 15 !== 0 ||
      endMinutes % 15 !== 0 ||
      endMinutes <= startMinutes ||
      new Date(startAtUtc).getTime() <= Date.now()
    ) {
      return null
    }

    return initialSchedule
  } catch {
    return null
  }
}

function durationBetweenTimes(startTime: string, endTime: string): number {
  const [startHours, startMinutes] = startTime.split(':').map(Number)
  const [endHours, endMinutes] = endTime.split(':').map(Number)
  return Math.max(
    1,
    (endHours || 0) * 60 + (endMinutes || 0) - ((startHours || 0) * 60 + (startMinutes || 0)),
  )
}

function participantOption(participant: MeetingParticipant): SearchableSelectOption {
  return {
    value: participant.userId,
    label: participant.userName,
    description: participant.userCode,
    employeeCode: participant.userCode,
  }
}

function buildAvailabilityInput(input: {
  roomId: number | null
  date: string
  startTime: string
  endTime: string
  participantCount: number
}): MeetingAvailabilityInput | null {
  if (
    !input.roomId ||
    !input.date ||
    !input.startTime ||
    !input.endTime ||
    input.participantCount < 1
  ) {
    return null
  }

  try {
    const startAtUtc = riyadhLocalDateTimeToUtcIso(input.date, input.startTime)
    const endAtUtc = riyadhLocalDateTimeToUtcIso(input.date, input.endTime)
    if (new Date(endAtUtc).getTime() <= new Date(startAtUtc).getTime()) return null

    return {
      roomId: input.roomId,
      startAtUtc,
      endAtUtc,
      participantCount: input.participantCount,
    }
  } catch {
    return null
  }
}

function formatSelectedDate(date: string, locale: string): string {
  const [year, month, day] = date.split('-').map(Number)
  const value = new Date(Date.UTC(year || 1970, (month || 1) - 1, day || 1, 12))
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(value)
}

function fileKey(file: File): string {
  return `${file.name}:${file.size}:${file.lastModified}`
}

export function MeetingEditorDialog({
  open,
  mode,
  presentation = 'modal',
  heading,
  description: dialogDescription,
  template = null,
  initialSchedule = null,
  initialValues = null,
  editMeeting = null,
  onOpenChange,
}: MeetingEditorDialogProps) {
  const { i18n, t } = useTranslation()
  const currentUser = useCurrentUser()
  const rooms = useActiveMeetingRooms()
  const templates = useMeetingTemplates(open)
  const createRequest = useCreateMeetingRequest()
  const createDirect = useCreateDirectMeeting()
  const updateHistorical = useUpdateHistoricalMeeting()
  const dependencies = useHistoricalMeetingEditDependencies(editMeeting?.meeting.id ?? null)
  const isHistoricalEdit = editMeeting !== null
  const uploadAttachment = useUploadMeetingAttachment()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const attachmentInputRef = useRef<HTMLInputElement>(null)
  const titleInputRef = useRef<HTMLInputElement>(null)
  const canRoom = canOrganizeRoomMeetings(currentUser.data?.access) || isHistoricalEdit
  const canCoordinate = canCoordinateMeetings(currentUser.data?.access)
  const allowHistoricalDates = isHistoricalEdit || (mode === 'DIRECT' && canCoordinate)
  const canZoom = canOrganizeZoomMeetings(currentUser.data?.access) || allowHistoricalDates

  const initialDurationMinutes = initialValues?.durationMinutes ?? template?.durationMinutes ?? 60
  const scheduleStartsUnselected = initialValues?.scheduleStartsUnselected === true
  const [defaultSchedule] = useState(() =>
    (isHistoricalEdit ? initialSchedule : usableInitialSchedule(initialSchedule)) ?? defaultMeetingSchedule(initialDurationMinutes),
  )
  const initialAttendees = initialValues?.attendees ?? template?.attendees ?? []
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(template?.id ?? null)
  const [title, setTitle] = useState(initialValues?.title ?? template?.title ?? '')
  const [description, setDescription] = useState(
    initialValues?.description ?? template?.description ?? '',
  )
  const [agendaItems, setAgendaItems] = useState<MeetingAgendaDraftItem[]>(() =>
    editMeeting?.agendaItems.map((item) => ({
      clientId: `agenda-${item.id}`,
      id: item.id,
      topic: item.topic,
      presenterUserId: item.presenter?.userId ?? null,
      plannedDurationMinutes: item.plannedDurationMinutes,
    })) ?? [],
  )
  const [agendaErrors, setAgendaErrors] = useState<Record<string, string>>({})
  const [agendaFocusItemId, setAgendaFocusItemId] = useState<string | null>(null)
  const [agendaFocusRequestId, setAgendaFocusRequestId] = useState(0)
  const [date, setDate] = useState(scheduleStartsUnselected ? '' : defaultSchedule.date)
  const [startTime, setStartTime] = useState(defaultSchedule.startTime)
  const [endTime, setEndTime] = useState(
    scheduleStartsUnselected
      ? addMinutes(defaultSchedule.startTime, initialDurationMinutes)
      : defaultSchedule.endTime,
  )
  const [timeSelected, setTimeSelected] = useState(!scheduleStartsUnselected)
  const [meetingMode, setMeetingMode] = useState<MeetingMode>(() => {
    const preferred = initialValues?.meetingMode ?? template?.meetingMode ?? 'ROOM'
    if (preferred === 'ZOOM' && canZoom) return 'ZOOM'
    if (preferred === 'ROOM' && canRoom) return 'ROOM'
    return canZoom ? 'ZOOM' : 'ROOM'
  })
  const [onlineJoinUrl, setOnlineJoinUrl] = useState(initialValues?.onlineJoinUrl ?? '')
  const [roomId, setRoomId] = useState<number | null>(() => {
    if (initialValues) return initialValues.roomId ?? null
    return initialSchedule?.roomId ?? (template?.defaultRoom?.isActive ? template.defaultRoom.id : null)
  })
  const [organizerAttending, setOrganizerAttending] = useState(
    initialValues?.organizerAttending ?? template?.organizerAttending ?? (mode === 'REQUEST'),
  )
  const [attendeeUserIds, setAttendeeUserIds] = useState<number[]>(() =>
    initialAttendees.map((attendee) => attendee.userId),
  )
  const [participantSearch, setParticipantSearch] = useState('')
  const [selectedParticipantOptions, setSelectedParticipantOptions] = useState<
    SearchableSelectOption[]
  >(() => initialAttendees.map(participantOption))
  const [pendingFiles, setPendingFiles] = useState<File[]>([])
  const [focusMode, setFocusMode] = useState<MeetingEditorFocusMode>('NONE')
  const [validationErrors, setValidationErrors] = useState<MeetingEditorValidationErrors>({})
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [scheduleFocusField, setScheduleFocusField] = useState<MeetingScheduleFocusField>(null)
  const [scheduleFocusRequestId, setScheduleFocusRequestId] = useState(0)
  const [scheduleSelectionState, setScheduleSelectionState] =
    useState<MeetingScheduleSelectionState | null>(null)

  const participantQuery = useMeetingParticipants(participantSearch, open)
  const currentUserId = currentUser.data?.user.userId
  const participantOptions = useMemo(() => {
    const byUserId = new Map<number, MeetingParticipant>()
    for (const page of participantQuery.data?.pages ?? []) {
      for (const participant of page.items) {
        if (participant.userId !== currentUserId) byUserId.set(participant.userId, participant)
      }
    }
    return [...byUserId.values()].map(participantOption)
  }, [currentUserId, participantQuery.data?.pages])

  const selectedAttendeeOptions = useMemo(
    () =>
      selectedParticipantOptions.filter((option) => attendeeUserIds.includes(Number(option.value))),
    [attendeeUserIds, selectedParticipantOptions],
  )

  const agendaParticipants = useMemo<MeetingParticipant[]>(() => {
    const values: MeetingParticipant[] = []
    const user = currentUser.data?.user
    if (organizerAttending && user) {
      values.push({
        userId: user.userId,
        userCode: user.userCode,
        userName: user.userName,
      })
    }

    for (const option of selectedAttendeeOptions) {
      values.push({
        userId: Number(option.value),
        userCode: option.description ?? '',
        userName: option.label,
      })
    }

    return values
  }, [currentUser.data?.user, organizerAttending, selectedAttendeeOptions])

  const templateOptions = useMemo<SearchableSelectOption[]>(
    () =>
      (templates.data ?? []).map((item) => ({
        value: item.id,
        label: item.name,
        description: `${item.title} · ${t('meetings.templates.durationValue', { count: item.durationMinutes })}`,
      })),
    [t, templates.data],
  )

  const participantCount = attendeeUserIds.length + (organizerAttending ? 1 : 0)
  const meetingDurationMinutes = durationBetweenTimes(startTime, endTime)
  const roomsForEditor = useMemo(() => {
    const all = rooms.data ?? []
    const previousRoom = editMeeting?.meeting.room
    return previousRoom && !all.some((room) => room.id === previousRoom.id)
      ? [previousRoom, ...all]
      : all
  }, [rooms.data, editMeeting])
  const selectedRoom = roomsForEditor.find((room) => room.id === roomId) ?? null
  const roomName = selectedRoom
    ? i18n.language.startsWith('ar')
      ? selectedRoom.nameAr
      : selectedRoom.nameEn
    : null
  const locale = i18n.language.startsWith('ar') ? 'ar-SA-u-ca-gregory' : 'en-SA'
  const timeFormat = currentUser.data?.preferences.timeFormat ?? '12H'
  const selectedTimeSummary = timeSelected
    ? `${formatClockTime(startTime, locale, timeFormat)} – ${formatClockTime(endTime, locale, timeFormat)}`
    : t('meetings.create.timeNotSelected')
  const selectedDateSummary = date
    ? formatSelectedDate(date, locale)
    : t('meetings.create.dateNotSelected')
  const editorGridClass =
    focusMode === 'DETAILS'
      ? 'xl:grid-cols-[minmax(0,1fr)_12rem]'
      : focusMode === 'SCHEDULE'
        ? 'xl:grid-cols-[12rem_minmax(0,1fr)]'
        : 'xl:grid-cols-[minmax(0,0.82fr)_minmax(0,1.3fr)]'

  const isHistoricalSelection = (() => {
    if (!allowHistoricalDates || !timeSelected || !date) return false
    try {
      return Date.parse(riyadhLocalDateTimeToUtcIso(date, endTime)) <= Date.now()
    } catch { return false }
  })()
  const availabilityInput = meetingMode === 'ROOM' && timeSelected
    ? buildAvailabilityInput({
        roomId,
        date,
        startTime,
        endTime,
        participantCount,
      })
    : null
  const availability = useMeetingAvailability(open && !isHistoricalEdit ? availabilityInput : null)
  const participantAvailabilityInput = (() => {
    if (!timeSelected || !date) return null
    try {
      return buildParticipantAvailabilityInput({
        startAtUtc: riyadhLocalDateTimeToUtcIso(date, startTime),
        endAtUtc: riyadhLocalDateTimeToUtcIso(date, endTime),
        participantUserIds: [
          ...attendeeUserIds,
          ...(organizerAttending && currentUserId ? [currentUserId] : []),
        ],
      })
    } catch {
      return null
    }
  })()
  const participantAvailability = useMeetingParticipantAvailability(
    open && !isHistoricalEdit ? participantAvailabilityInput : null,
  )
  const saveMutation = mode === 'DIRECT' ? createDirect : createRequest
  const isSaving = saveMutation.isPending || updateHistorical.isPending || uploadAttachment.isPending
  const lockedUserIds = dependencies.data?.participants.map((item) => item.userId) ?? []
  const protectedAgendaIds = dependencies.data?.agendaIds ?? []
  const organizerLockReasons = dependencies.data?.participants.find(
    (item) => item.userId === currentUserId,
  )?.reasons ?? []
  const originalEditSignature = editMeeting && initialValues && initialSchedule
    ? JSON.stringify({
      title: initialValues.title,
      description: initialValues.description ?? '',
      mode: initialValues.meetingMode,
      roomId: initialValues.roomId,
      url: initialValues.onlineJoinUrl ?? '',
      attending: initialValues.organizerAttending,
      attendees: initialValues.attendees.map((person) => person.userId).sort((a, b) => a - b),
      date: initialSchedule.date, startTime: initialSchedule.startTime, endTime: initialSchedule.endTime,
      agenda: editMeeting.agendaItems.map((item) => [item.id, item.topic, item.presenter?.userId ?? null, item.plannedDurationMinutes]),
    }) : null
  const currentEditSignature = JSON.stringify({
    title, description, mode: meetingMode, roomId, url: onlineJoinUrl,
    attending: organizerAttending, attendees: [...attendeeUserIds].sort((a, b) => a - b),
    date, startTime, endTime,
    agenda: agendaItems.map((item) => [item.id ?? null, item.topic, item.presenterUserId, item.plannedDurationMinutes]),
  })
  const hasUnsavedHistoricalChanges = Boolean(
    isHistoricalEdit && (pendingFiles.length > 0 || originalEditSignature !== currentEditSignature),
  )
  function requestClose() {
    if (isSaving) return
    if (hasUnsavedHistoricalChanges) setConfirmDiscard(true)
    else onOpenChange(false)
  }

  function applyTemplate(selected: MeetingTemplate) {
    setValidationErrors({})
    setSelectedTemplateId(selected.id)
    setTitle(selected.title)
    setDescription(selected.description ?? '')
    setAgendaItems([])
    setAgendaErrors({})
    const nextMode: MeetingMode = selected.meetingMode === 'ZOOM' && canZoom ? 'ZOOM' : canRoom ? 'ROOM' : 'ZOOM'
    setMeetingMode(nextMode)
    setOnlineJoinUrl('')
    setRoomId(nextMode === 'ROOM' && selected.defaultRoom?.isActive ? selected.defaultRoom.id : null)
    setOrganizerAttending(selected.organizerAttending)
    setAttendeeUserIds(selected.attendees.map((attendee) => attendee.userId))
    setSelectedParticipantOptions(selected.attendees.map(participantOption))
    setEndTime(addMinutes(startTime, selected.durationMinutes))
  }

  function updateAttendees(values: Array<string | number>) {
    setValidationErrors((current) => {
      const next = { ...current }
      delete next.capacity
      return next
    })
    const ids = values.map(Number)
    setAttendeeUserIds(ids)
    if (ids.length > 0 || organizerAttending) clearValidationError('attendees')
    setSelectedParticipantOptions((current) => {
      const byValue = new Map(current.map((option) => [String(option.value), option]))
      participantOptions.forEach((option) => byValue.set(String(option.value), option))
      return ids
        .map((id) => byValue.get(String(id)))
        .filter((option): option is SearchableSelectOption => Boolean(option))
    })
  }

  function updateOrganizerAttendance(nextAttending: boolean) {
    setOrganizerAttending(nextAttending)
    if (nextAttending) {
      clearValidationError('attendees')
      return
    }

    if (currentUserId) {
      setAgendaItems((current) =>
        current.map((item) =>
          item.presenterUserId === currentUserId
            ? { ...item, presenterUserId: null }
            : item,
        ),
      )
    }
  }

  function addPendingFiles(files: FileList | null) {
    if (!files || files.length === 0) return

    const existingKeys = new Set(pendingFiles.map(fileKey))
    const nextFiles = [...pendingFiles]

    for (const file of Array.from(files)) {
      if (nextFiles.length >= MEETING_ATTACHMENT_MAX_COUNT) {
        toast.error(t('meetings.create.attachmentLimit', { count: MEETING_ATTACHMENT_MAX_COUNT }))
        break
      }
      if (existingKeys.has(fileKey(file))) continue

      const validationError = validateMeetingAttachmentFile(file)
      if (validationError === 'TYPE') {
        toast.error(t('meetings.files.errors.type'))
        continue
      }
      if (validationError === 'SIZE') {
        toast.error(t('meetings.files.errors.tooLarge'))
        continue
      }

      existingKeys.add(fileKey(file))
      nextFiles.push(file)
    }

    setPendingFiles(nextFiles)
    if (attachmentInputRef.current) attachmentInputRef.current.value = ''
  }

  function clearValidationError(field: keyof MeetingEditorValidationErrors) {
    setValidationErrors((current) => {
      if (!current[field]) return current
      return { ...current, [field]: undefined }
    })
  }

  function clearAgendaError(clientId: string) {
    setAgendaErrors((current) => {
      if (!current[clientId]) return current
      const next = { ...current }
      delete next[clientId]
      return next
    })
  }

  function focusAgendaError(clientId: string) {
    setFocusMode('DETAILS')
    setAgendaFocusItemId(clientId)
    setAgendaFocusRequestId((current) => current + 1)
  }

  function focusValidationError(field: 'title' | Exclude<MeetingScheduleFocusField, null>) {
    if (field === 'title') {
      setFocusMode('DETAILS')
      window.requestAnimationFrame(() => {
        titleInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        titleInputRef.current?.focus()
      })
      return
    }

    setFocusMode('SCHEDULE')
    setScheduleFocusField(field)
    setScheduleFocusRequestId((current) => current + 1)
  }

  function validateBeforeSubmit(): boolean {
    const nextErrors: MeetingEditorValidationErrors = {}

    if (!title.trim()) nextErrors.title = t('meetings.create.validation.titleRequired')
    if (isHistoricalEdit && !dependencies.data) nextErrors.attendees = t('meetings.historicalEdit.loadingDependencies')

    const nextAgendaErrors = Object.fromEntries(
      agendaItems
        .filter((item) => !item.topic.trim())
        .map((item) => [
          item.clientId,
          t('meetings.create.agenda.topicRequired'),
        ]),
    )
    setAgendaErrors(nextAgendaErrors)

    if (participantCount < 1) {
      nextErrors.attendees = t('meetings.create.validation.attendeeRequired')
    }
    if (!date) nextErrors.date = t('meetings.create.validation.dateRequired')
    if (meetingMode === 'ROOM' && !roomId) nextErrors.room = t('meetings.create.validation.roomRequired')
    if (meetingMode === 'ZOOM' && !isValidZoomJoinUrl(onlineJoinUrl)) {
      nextErrors.onlineJoinUrl = t('meetings.zoom.invalidJoinLink')
    }

    const startMinutes = Number(startTime.slice(0, 2)) * 60 + Number(startTime.slice(3, 5))
    const endMinutes = Number(endTime.slice(0, 2)) * 60 + Number(endTime.slice(3, 5))
    if (!timeSelected) {
      nextErrors.time = t('meetings.create.validation.timeRequired')
    } else if (!startTime || !endTime || endMinutes <= startMinutes) {
      nextErrors.time = t('meetings.create.validation.timeRequired')
    } else if (startMinutes % 15 !== 0 || endMinutes % 15 !== 0) {
      nextErrors.time = t('meetings.create.validation.timeIncrement')
    } else {
      try {
        const selectedStartAtUtc = riyadhLocalDateTimeToUtcIso(date, startTime)
        if (isHistoricalEdit && !isHistoricalSelection) {
          nextErrors.time = t('meetings.historicalEdit.pastOnly')
        } else if (new Date(selectedStartAtUtc).getTime() <= Date.now() && !isHistoricalSelection) {
          nextErrors.time = t('meetings.create.validation.timePassed')
        }
        if (meetingMode === 'ZOOM' && mode === 'DIRECT' && !canOrganizeZoomMeetings(currentUser.data?.access) && !isHistoricalSelection) {
          nextErrors.time = t('meetings.historical.zoomFutureRestricted')
        }
      } catch {
        nextErrors.time = t('meetings.create.validation.timeRequired')
      }
    }

    if (meetingMode === 'ROOM' && !nextErrors.time && roomId && participantCount > 0 && !availabilityInput) {
      nextErrors.time = t('meetings.create.validation.timeRequired')
    }

    if (meetingMode === 'ROOM' && mode === 'DIRECT' && selectedRoom && selectedRoom.capacity < participantCount) {
      nextErrors.capacity = t('meetings.create.validation.capacity', {
        participants: participantCount,
        capacity: selectedRoom.capacity,
      })
    }

    if (meetingMode === 'ROOM' && mode === 'DIRECT' && !isHistoricalEdit && availabilityInput && !nextErrors.capacity) {
      if (availability.isFetching || availability.isPending) {
        nextErrors.time = t('meetings.create.validation.availabilityChecking')
      } else if (availability.isError || !availability.data) {
        nextErrors.time = t('meetings.create.validation.availabilityCheckFailed')
      } else if (!availability.data.isRoomActive) {
        nextErrors.room = t('meetings.availability.inactive')
      } else if (!availability.data.hasCapacity) {
        nextErrors.capacity = t('meetings.create.validation.capacity', {
          participants: availability.data.participantCount,
          capacity: availability.data.roomCapacity,
        })
      } else if (!availability.data.isAvailable) {
        nextErrors.time = t('meetings.create.validation.timeBusy')
      }
    }

    setValidationErrors(nextErrors)
    const order: Array<keyof MeetingEditorValidationErrors> = [
      'title',
      'attendees',
      'onlineJoinUrl',
      'date',
      'room',
      'capacity',
      'time',
    ]
    const firstFieldError = order.find((field) => field && nextErrors[field])
    const firstAgendaError = agendaItems.find((item) => nextAgendaErrors[item.clientId])

    if (!firstFieldError && !firstAgendaError) return true

    const errorCount =
      Object.values(nextErrors).filter(Boolean).length + Object.keys(nextAgendaErrors).length
    toast.error(
      t(
        errorCount === 1
          ? 'meetings.create.validation.fixOne'
          : 'meetings.create.validation.fixMany',
        { count: errorCount },
      ),
    )

    if (firstFieldError === 'title') {
      focusValidationError('title')
    } else if (firstFieldError === 'attendees') {
      setFocusMode('DETAILS')
    } else if (firstFieldError === 'onlineJoinUrl') {
      setFocusMode('SCHEDULE')
    } else if (firstAgendaError) {
      focusAgendaError(firstAgendaError.clientId)
    } else if (firstFieldError) {
      focusValidationError(firstFieldError)
    }
    return false
  }

  async function submit() {
    if (isSaving || !validateBeforeSubmit()) return
    let startAtUtc: string
    let endAtUtc: string
    try {
      startAtUtc = riyadhLocalDateTimeToUtcIso(date, startTime)
      endAtUtc = riyadhLocalDateTimeToUtcIso(date, endTime)
    } catch {
      return
    }
    if (meetingMode === 'ROOM' && !availabilityInput) return

    try {
      const values = {
        title: title.trim(),
        description: description.trim() || null,
        meetingMode,
        roomId: meetingMode === 'ROOM' ? roomId : null,
        onlineJoinUrl: meetingMode === 'ZOOM' ? onlineJoinUrl.trim() : null,
        startAtUtc,
        endAtUtc,
        organizerAttending,
        attendeeUserIds,
        agendaItems: agendaItems.map((item) => ({
          topic: item.topic.trim(),
          presenterUserId: item.presenterUserId,
          plannedDurationMinutes: item.plannedDurationMinutes,
        })),
        followUpOfMeetingId: initialValues?.followUpOfMeetingId ?? null,
      }
      const meeting = isHistoricalEdit && editMeeting
        ? (await updateHistorical.mutateAsync({
            ...values,
            meetingId: editMeeting.meeting.id,
            meetingRowVersion: editMeeting.meeting.meetingRowVersion,
            revisionRowVersion: editMeeting.meeting.revisionRowVersion,
            agendaItems: agendaItems.map((item) => ({
              id: item.id ?? null,
              topic: item.topic.trim(),
              presenterUserId: item.presenterUserId,
              plannedDurationMinutes: item.plannedDurationMinutes,
            })),
          })).meeting
        : await saveMutation.mutateAsync(values)

      let failedUploads = 0
      for (const file of pendingFiles) {
        try {
          await uploadAttachment.mutateAsync({ meetingId: meeting.id, file })
        } catch {
          failedUploads += 1
        }
      }

      toast.success(
        t(isHistoricalEdit ? 'meetings.historicalEdit.saved' : meeting.isHistoricalEntry ? 'meetings.historical.saved' : meetingMode === 'ZOOM' || mode === 'DIRECT' ? 'meetings.directScheduled' : 'meetings.requestSubmitted'),
      )
      if (failedUploads > 0) {
        toast.error(
          t('meetings.create.attachmentsUploadFailed', {
            count: failedUploads,
          }),
        )
      }
      onOpenChange(false)
      if (!isHistoricalEdit && meeting.isHistoricalEntry) navigate(`/meetings/${meeting.id}?tab=follow-up`)
    } catch (error) {
      const apiError = toApiClientError(error)
      const message = meetingMutationErrorMessage(t, error, t('meetings.errors.save'))

      if (
        apiError.code === 'MEETING_ROOM_TIME_CONFLICT' ||
        apiError.code === 'MEETING_ROOM_SCHEDULE_BUSY' ||
        apiError.code === 'MEETING_SCHEDULE_IN_PAST' ||
        apiError.code === 'INVALID_MEETING_TIME_INCREMENT'
      ) {
        setValidationErrors((current) => ({ ...current, time: message }))
        focusValidationError('time')
        if (
          apiError.code === 'MEETING_ROOM_TIME_CONFLICT' ||
          apiError.code === 'MEETING_ROOM_SCHEDULE_BUSY'
        ) {
          void queryClient.invalidateQueries({ queryKey: meetingsQueryKey })
        }
      } else if (apiError.code === 'MEETING_ROOM_CAPACITY_EXCEEDED') {
        setValidationErrors((current) => ({ ...current, capacity: message }))
        focusValidationError('capacity')
      } else if (apiError.code === 'ACTIVE_MEETING_ROOM_REQUIRED') {
        setValidationErrors((current) => ({ ...current, room: message }))
        focusValidationError('room')
      }

      toast.error(message)
    }
  }

  const availabilityMessage = scheduleSelectionState?.isPast && !isHistoricalSelection
    ? t('meetings.create.selectedTimePassedHint')
    : availability.data
      ? availability.data.canSchedule
        ? t('meetings.availability.available')
        : !availability.data.isRoomActive
          ? t('meetings.availability.inactive')
          : !availability.data.hasCapacity
            ? t('meetings.availability.capacity', {
                capacity: availability.data.roomCapacity,
                participants: availability.data.participantCount,
              })
            : t('meetings.availability.busy')
      : null

  return (
    <>
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) requestClose()
        else onOpenChange(nextOpen)
      }}
    >
      <DialogContent
        variant={presentation}
        closeLabel={t('common.close')}
        className={cn(
          'p-0',
          presentation === 'drawer'
            ? 'h-dvh w-[min(54rem,96vw)] max-w-none'
            : 'max-h-[96vh] w-[min(88rem,calc(100vw-1rem))]',
        )}
      >
        <div className="min-h-0">
          <header className="border-b px-5 py-5 pe-14 sm:px-6 sm:py-6 sm:pe-16">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex min-w-0 items-start gap-3">
                <span className="bg-primary/10 text-primary grid size-11 shrink-0 place-items-center rounded-xl">
                  <CalendarPlus2 aria-hidden="true" className="size-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <DialogTitle className="text-xl font-semibold sm:text-2xl">
                      {heading ??
                        t(
                          mode === 'DIRECT'
                            ? 'meetings.createDirectTitle'
                            : 'meetings.createRequestTitle',
                        )}
                    </DialogTitle>
                    <span
                      className={cn(
                        'rounded-full px-2.5 py-1 text-xs font-semibold',
                        mode === 'DIRECT'
                          ? 'bg-success/10 text-success'
                          : 'bg-primary/10 text-primary',
                      )}
                    >
                      {t(
                        mode === 'DIRECT'
                          ? 'meetings.create.directBadge'
                          : 'meetings.create.requestBadge',
                      )}
                    </span>
                  </div>
                  <DialogDescription className="text-muted-foreground mt-1 max-w-3xl text-sm leading-6">
                    {dialogDescription ??
                      t(
                        mode === 'DIRECT'
                          ? 'meetings.createDirectDescription'
                          : 'meetings.createRequestDescription',
                      )}
                  </DialogDescription>
                </div>
              </div>
            </div>
          </header>

          {canRoom && canZoom ? (
            <div className="border-b px-5 py-4 sm:px-6">
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={isSaving}
                  aria-pressed={meetingMode === 'ROOM'}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border p-4 text-start transition',
                    meetingMode === 'ROOM' ? 'border-primary bg-primary/5 ring-1 ring-primary/15' : 'hover:bg-muted/40',
                  )}
                  onClick={() => {
                    setMeetingMode('ROOM')
                    setOnlineJoinUrl('')
                    clearValidationError('onlineJoinUrl')
                  }}
                >
                  <Building2 aria-hidden="true" className="text-primary mt-0.5 size-5" />
                  <span>
                    <span className="block text-sm font-semibold">{t('meetings.zoom.roomType')}</span>
                    <span className="text-muted-foreground mt-1 block text-xs leading-5">{t('meetings.zoom.roomTypeHint')}</span>
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isSaving}
                  aria-pressed={meetingMode === 'ZOOM'}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border p-4 text-start transition',
                    meetingMode === 'ZOOM' ? 'border-[#2D8CFF]/60 bg-[#2D8CFF]/5 ring-1 ring-[#2D8CFF]/15' : 'hover:bg-muted/40',
                  )}
                  onClick={() => {
                    setMeetingMode('ZOOM')
                    setRoomId(null)
                    clearValidationError('room')
                    clearValidationError('capacity')
                    clearValidationError('time')
                  }}
                >
                  <Video aria-hidden="true" className="mt-0.5 size-5 text-[#2D8CFF]" />
                  <span>
                    <span className="block text-sm font-semibold">{t('meetings.zoom.zoomType')}</span>
                    <span className="text-muted-foreground mt-1 block text-xs leading-5">{t('meetings.zoom.zoomTypeHint')}</span>
                  </span>
                </button>
              </div>
            </div>
          ) : null}

          <div
            className={cn(
              'grid min-h-0 transition-[grid-template-columns] duration-300 ease-out',
              editorGridClass,
            )}
          >
            {focusMode !== 'SCHEDULE' ? (
              <section
                className="space-y-6 border-b p-5 sm:p-6 xl:border-e xl:border-b-0 xl:p-7"
                onClick={() => {
                  if (!isSaving && focusMode !== 'DETAILS') setFocusMode('DETAILS')
                }}
              >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="bg-muted text-muted-foreground grid size-10 shrink-0 place-items-center rounded-xl">
                    <UsersRound aria-hidden="true" className="size-5" />
                  </span>
                  <div>
                    <h2 className="font-semibold">{t('meetings.create.detailsTitle')}</h2>
                    <p className="text-muted-foreground mt-1 text-sm leading-6">
                      {t('meetings.create.detailsDescription')}
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  aria-pressed={focusMode === 'DETAILS'}
                  disabled={isSaving}
                  onClick={(event) => {
                    event.stopPropagation()
                    setFocusMode((current) => (current === 'DETAILS' ? 'NONE' : 'DETAILS'))
                  }}
                >
                  {focusMode === 'DETAILS' ? (
                    <Minimize2 aria-hidden="true" className="size-4" />
                  ) : (
                    <Maximize2 aria-hidden="true" className="size-4" />
                  )}
                  {t(
                    focusMode === 'DETAILS'
                      ? 'meetings.create.showBothSections'
                      : 'meetings.create.focusSection',
                  )}
                </Button>
              </div>

              {!isHistoricalEdit && (templateOptions.length > 0 || templates.isPending) ? (
                <div className="bg-muted/30 rounded-xl border p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <Sparkles aria-hidden="true" className="text-primary size-4" />
                    <div>
                      <p className="text-sm font-semibold">{t('meetings.create.startFromTemplate')}</p>
                      <p className="text-muted-foreground text-xs">
                        {t('meetings.create.templateHint')}
                      </p>
                    </div>
                  </div>
                  <SearchableMultiSelect
                    value={selectedTemplateId}
                    options={templateOptions}
                    placeholder={t('meetings.create.templatePlaceholder')}
                    searchPlaceholder={t('meetings.create.templateSearch')}
                    noResultsText={t('meetings.create.noTemplates')}
                    loading={templates.isPending}
                    onChange={(value) => {
                      if (value === null) {
                        setSelectedTemplateId(null)
                        return
                      }
                      const selected = templates.data?.find((item) => item.id === Number(value))
                      if (selected) applyTemplate(selected)
                    }}
                  />
                </div>
              ) : null}

              <div className="space-y-4">
                <InputField
                  ref={titleInputRef}
                  required
                  label={t('meetings.fields.title')}
                  value={title}
                  maxLength={250}
                  error={validationErrors.title}
                  onChange={(event) => {
                    setTitle(event.target.value)
                    if (event.target.value.trim()) clearValidationError('title')
                  }}
                />
                <TextareaField
                  label={t('meetings.fields.descriptionPurpose')}
                  value={description}
                  maxLength={10000}
                  onChange={(event) => setDescription(event.target.value)}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium">
                  {t('meetings.create.participantsTitle')}
                </label>

                <div className="bg-muted/20 mb-3 rounded-xl border p-3">
                  <div className="flex items-start gap-3">
                    <span className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-full">
                      <UserRound aria-hidden="true" className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold">
                          {currentUser.data?.user.userName ?? t('meetings.create.organizerAttendance.you')}
                        </p>
                        <span
                          className={cn(
                            'inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium',
                            organizerAttending
                              ? 'bg-primary/10 text-primary'
                              : 'bg-muted text-muted-foreground',
                          )}
                        >
                          {t(
                            organizerAttending
                              ? 'meetings.create.organizerAttendance.attending'
                              : 'meetings.create.organizerAttendance.notAttending',
                          )}
                        </span>
                      </div>
                      <p className="text-muted-foreground mt-0.5 text-xs">
                        {t(
                          mode === 'DIRECT'
                            ? 'meetings.create.organizerAttendance.coordinatorRole'
                            : 'meetings.create.organizerAttendance.organizerRole',
                        )}
                      </p>
                    </div>
                  </div>

                  <label className="bg-background mt-3 flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5">
                    <input
                      type="checkbox"
                      checked={organizerAttending}
                      disabled={isSaving || (isHistoricalEdit && (!dependencies.data || (currentUserId !== undefined && lockedUserIds.includes(currentUserId))))}
                      className="accent-primary mt-0.5 size-4 shrink-0"
                      onChange={(event) => updateOrganizerAttendance(event.target.checked)}
                    />
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">
                        {t('meetings.create.organizerAttendance.willAttend')}
                      </span>
                      <span className="text-muted-foreground mt-0.5 block text-xs leading-5">
                        {t('meetings.create.organizerAttendance.remainsOrganizer')}
                      </span>
                    </span>
                  </label>
                  {isHistoricalEdit && organizerLockReasons.length > 0 ? (
                    <p role="status" className="text-muted-foreground mt-2 text-xs leading-5">
                      {describeProtectedParticipant(
                        t,
                        organizerLockReasons,
                        currentUser.data?.user.userName,
                      )}
                    </p>
                  ) : null}
                </div>

                <label className="mb-1.5 block text-sm font-medium">
                  {t('meetings.fields.attendees')}
                </label>
                <MeetingParticipantPicker
                  values={attendeeUserIds}
                  options={participantOptions}
                  selectedOptions={selectedParticipantOptions}
                  searchValue={participantSearch}
                  participantCount={participantCount}
                  roomCapacity={meetingMode === 'ROOM' ? (selectedRoom?.capacity ?? null) : null}
                  loading={participantQuery.isPending}
                  loadingMore={participantQuery.isFetchingNextPage}
                  hasMore={participantQuery.hasNextPage}
                  disabled={isSaving || (isHistoricalEdit && !dependencies.data)}
                  lockedUserIds={lockedUserIds}
                  lockedUserReasons={dependencies.data?.participants ?? []}
                  participantConflicts={participantAvailability.isError ? [] : (participantAvailability.data?.conflicts ?? [])}
                  participantConflictsLoading={participantAvailability.isFetching}
                  onSearchChange={setParticipantSearch}
                  onLoadMore={() => {
                    void participantQuery.fetchNextPage()
                  }}
                  onChange={updateAttendees}
                />
                <MeetingParticipantConflictNotice
                  availability={participantAvailability.data}
                  isChecking={participantAvailability.isFetching}
                  isError={participantAvailability.isError}
                  className="mt-2"
                />
                {validationErrors.attendees ? (
                  <p role="alert" className="text-destructive mt-2 text-xs font-medium">
                    {validationErrors.attendees}
                  </p>
                ) : (
                  <p className="text-muted-foreground mt-2 text-xs leading-5">
                    {t('meetings.create.organizerAttendance.summary', {
                      count: participantCount,
                    })}
                  </p>
                )}
              </div>

              <MeetingAgendaEditor
                items={agendaItems}
                participants={agendaParticipants}
                organizerUserId={currentUserId ?? null}
                meetingDurationMinutes={meetingDurationMinutes}
                disabled={isSaving || (isHistoricalEdit && !dependencies.data)}
                protectedAgendaIds={protectedAgendaIds}
                protectedAgendaDetails={dependencies.data?.agenda ?? []}
                preserveInvalidPresenters={isHistoricalEdit}
                errors={agendaErrors}
                focusItemId={agendaFocusItemId}
                focusRequestId={agendaFocusRequestId}
                onChange={setAgendaItems}
                onErrorClear={clearAgendaError}
              />

              <div className="border-t pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Paperclip aria-hidden="true" className="text-muted-foreground mt-0.5 size-4" />
                    <div>
                      <p className="text-sm font-semibold">{t('meetings.create.attachments')}</p>
                      <p className="text-muted-foreground mt-0.5 text-xs leading-5">
                        {t('meetings.create.attachmentsHint')}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isSaving || pendingFiles.length >= MEETING_ATTACHMENT_MAX_COUNT}
                    onClick={() => attachmentInputRef.current?.click()}
                  >
                    <Paperclip aria-hidden="true" className="size-4" />
                    {t('meetings.create.addFiles')}
                  </Button>
                </div>
                <input
                  ref={attachmentInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  accept={MEETING_ATTACHMENT_EXTENSIONS.join(',')}
                  onChange={(event) => addPendingFiles(event.target.files)}
                />

                {pendingFiles.length > 0 ? (
                  <div className="mt-3 space-y-2">
                    {pendingFiles.map((file) => (
                      <div
                        key={fileKey(file)}
                        className="flex items-center gap-3 rounded-lg border px-3 py-2.5"
                      >
                        <span className="bg-muted grid size-8 shrink-0 place-items-center rounded-lg">
                          <FileText aria-hidden="true" className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium">{file.name}</p>
                          <p className="text-muted-foreground mt-0.5 text-[11px]">
                            {formatMeetingAttachmentBytes(file.size)}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={t('meetings.create.removeFile', { name: file.name })}
                          disabled={isSaving}
                          onClick={() =>
                            setPendingFiles((current) =>
                              current.filter((item) => fileKey(item) !== fileKey(file)),
                            )
                          }
                        >
                          <X aria-hidden="true" className="size-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            </section>
            ) : (
              <aside
                className="bg-background flex min-h-44 flex-col justify-between gap-5 border-b p-4 xl:min-h-full xl:border-e xl:border-b-0"
                onClick={() => {
                  if (!isSaving) setFocusMode('DETAILS')
                }}
              >
                <div>
                  <span className="bg-muted text-muted-foreground grid size-9 place-items-center rounded-lg">
                    <UsersRound aria-hidden="true" className="size-4" />
                  </span>
                  <p className="text-muted-foreground mt-4 text-[11px] font-semibold tracking-wide uppercase">
                    {t('meetings.create.detailsTitle')}
                  </p>
                  <p className="mt-2 line-clamp-3 text-sm font-semibold">
                    {title.trim() || t('meetings.create.detailsSummaryEmpty')}
                  </p>
                  <p className="text-muted-foreground mt-2 text-xs leading-5">
                    {t('meetings.create.attendeeSummary', {
                      attendees: attendeeUserIds.length,
                      participants: participantCount,
                    })}
                  </p>
                  {agendaItems.length > 0 ? (
                    <p className="text-muted-foreground mt-1 text-xs">
                      {t('meetings.create.agenda.topicCount', { count: agendaItems.length })}
                    </p>
                  ) : null}
                  {pendingFiles.length > 0 ? (
                    <p className="text-muted-foreground mt-1 text-xs">
                      {t('meetings.create.pendingFilesSummary', { count: pendingFiles.length })}
                    </p>
                  ) : null}
                </div>
                <Button variant="outline" size="sm" onClick={() => setFocusMode('DETAILS')}>
                  <Maximize2 aria-hidden="true" className="size-4" />
                  {t('meetings.create.expandSection')}
                </Button>
              </aside>
            )}

            {focusMode !== 'DETAILS' ? (
              meetingMode === 'ZOOM' ? (
                <ZoomMeetingSchedulePanel
                  date={date}
                  startTime={startTime}
                  endTime={endTime}
                  onlineJoinUrl={onlineJoinUrl}
                  disabled={isSaving}
                  allowPast={allowHistoricalDates}
                  focused={focusMode === 'SCHEDULE'}
                  errors={validationErrors}
                  onFocusToggle={() => setFocusMode((current) => (current === 'SCHEDULE' ? 'NONE' : 'SCHEDULE'))}
                  onDateChange={(nextDate) => {
                    setDate(nextDate)
                    if (nextDate) clearValidationError('date')
                  }}
                  onTimeChange={(nextStart, nextEnd) => {
                    setStartTime(nextStart)
                    setEndTime(nextEnd)
                    setTimeSelected(true)
                    clearValidationError('time')
                  }}
                  onJoinUrlChange={setOnlineJoinUrl}
                  onValidationClear={(field) => clearValidationError(field)}
                />
              ) : (
              <MeetingSchedulePicker
                date={date}
                roomId={roomId}
                rooms={roomsForEditor}
                participantCount={participantCount}
                startTime={startTime}
                endTime={endTime}
                timeSelected={timeSelected}
                disabled={isSaving}
                allowBusySelection={mode === 'REQUEST' || isHistoricalEdit}
                allowPast={allowHistoricalDates}
                focused={focusMode === 'SCHEDULE'}
                validationErrors={validationErrors}
                focusField={scheduleFocusField}
                focusRequestId={scheduleFocusRequestId}
                onValidationClear={clearValidationError}
                onSelectionStateChange={setScheduleSelectionState}
                onFocusToggle={() =>
                  setFocusMode((current) => (current === 'SCHEDULE' ? 'NONE' : 'SCHEDULE'))
                }
                onFocusRequest={() => {
                  if (!isSaving && focusMode !== 'SCHEDULE') setFocusMode('SCHEDULE')
                }}
                onDateChange={(nextDate) => {
                  setDate(nextDate)
                  if (nextDate) clearValidationError('date')
                }}
                onRoomChange={(nextRoomId) => {
                  setRoomId(nextRoomId)
                  if (nextRoomId) clearValidationError('room')
                  clearValidationError('capacity')
                  clearValidationError('time')
                }}
                showDurationPicker={false}
                directTimeRangeSelection
                onTimeChange={(nextStart, nextEnd) => {
                  setStartTime(nextStart)
                  setEndTime(nextEnd)
                  setTimeSelected(true)
                  clearValidationError('time')
                }}
              />
              )
            ) : (
              <aside
                className="bg-muted/20 flex min-h-44 flex-col justify-between gap-5 border-b p-4 xl:min-h-full xl:border-b-0"
                onClick={() => {
                  if (!isSaving) setFocusMode('SCHEDULE')
                }}
              >
                <div>
                  <span className="bg-primary/10 text-primary grid size-9 place-items-center rounded-lg">
                    <CalendarDays aria-hidden="true" className="size-4" />
                  </span>
                  <p className="text-muted-foreground mt-4 text-[11px] font-semibold tracking-wide uppercase">
                    {t('meetings.create.scheduleTitle')}
                  </p>
                  <p className="mt-2 text-sm font-semibold">{selectedDateSummary}</p>
                  <p className="mt-1 text-xs font-medium tabular-nums">{selectedTimeSummary}</p>
                  <p className="text-muted-foreground mt-2 line-clamp-2 text-xs leading-5">
                    {meetingMode === 'ZOOM' ? t('meetings.zoom.zoomType') : (roomName ?? t('meetings.create.scheduleSummaryEmpty'))}
                  </p>
                  {meetingMode === 'ROOM' && selectedRoom ? (
                    <p className="text-muted-foreground mt-1 text-xs">
                      {t('meetings.create.capacitySummary', {
                        participants: participantCount,
                        capacity: selectedRoom.capacity,
                      })}
                    </p>
                  ) : null}
                </div>
                <Button variant="outline" size="sm" onClick={() => setFocusMode('SCHEDULE')}>
                  <Maximize2 aria-hidden="true" className="size-4" />
                  {t('meetings.create.expandSection')}
                </Button>
              </aside>
            )}
          </div>

          <footer className="bg-background/95 sticky bottom-0 z-10 border-t px-5 py-4 backdrop-blur sm:px-6">
            <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                  <span className="font-semibold">{t('meetings.create.summaryTitle')}</span>
                  {(meetingMode === 'ZOOM' && date && timeSelected && onlineJoinUrl.trim()) || (availabilityInput && roomName) ? (
                    <>
                      <span className="text-muted-foreground">•</span>
                      <span>{selectedDateSummary}</span>
                      <span className="text-muted-foreground">•</span>
                      <span className="font-medium tabular-nums">
                        {selectedTimeSummary}
                      </span>
                      <span className="text-muted-foreground">•</span>
                      <span>{meetingMode === 'ZOOM' ? t('meetings.zoom.zoomType') : roomName}</span>
                      <span className="text-muted-foreground">•</span>
                      <span>{t('meetings.participantCount', { count: participantCount })}</span>
                      <span className="text-muted-foreground">•</span>
                      <span>
                        {t(
                          organizerAttending
                            ? 'meetings.create.organizerAttendance.organizerAttendingSummary'
                            : 'meetings.create.organizerAttendance.organizerNotAttendingSummary',
                        )}
                      </span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">
                      {t('meetings.create.summaryIncomplete')}
                    </span>
                  )}
                </div>

                {meetingMode === 'ROOM' && availabilityInput && !isHistoricalEdit ? (
                  <div className="mt-2 flex items-start gap-2 text-xs">
                    {availability.isFetching ? (
                      <Loader2
                        aria-hidden="true"
                        className="text-muted-foreground mt-0.5 size-3.5 shrink-0 animate-spin"
                      />
                    ) : scheduleSelectionState?.isPast && !isHistoricalSelection ? (
                      <AlertTriangle
                        aria-hidden="true"
                        className="text-warning mt-0.5 size-3.5 shrink-0"
                      />
                    ) : availability.data?.canSchedule ? (
                      <CheckCircle2
                        aria-hidden="true"
                        className="text-success mt-0.5 size-3.5 shrink-0"
                      />
                    ) : (
                      <AlertTriangle
                        aria-hidden="true"
                        className="text-warning mt-0.5 size-3.5 shrink-0"
                      />
                    )}
                    <div>
                      <span
                        className={cn(
                          'font-medium',
                          (!scheduleSelectionState?.isPast || isHistoricalSelection) && availability.data?.canSchedule
                            ? 'text-success'
                            : 'text-foreground',
                        )}
                      >
                        {availability.isFetching
                          ? t('meetings.availability.checking')
                          : availabilityMessage ?? t('meetings.availability.unavailable')}
                      </span>
                      {mode === 'REQUEST' &&
                      availability.data &&
                      !availability.data.canSchedule &&
                      !scheduleSelectionState?.isPast ? (
                        <span className="text-muted-foreground ms-1">
                          {t('meetings.availability.requestCanContinue')}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ) : null}
                {isHistoricalSelection ? (
                  <p className="text-muted-foreground mt-1.5 text-xs">
                    <span className="font-semibold">{t('meetings.historical.badge')}</span>
                    {' — '}{t('meetings.historical.notice')}
                  </p>
                ) : null}
              </div>

              <div className="flex shrink-0 justify-end gap-2">
                <Button
                  variant="outline"
                  disabled={isSaving}
                  onClick={requestClose}
                >
                  {t('common.cancel')}
                </Button>
                <Button disabled={isSaving} onClick={() => void submit()}>
                  {isSaving ? (
                    <Loader2 aria-hidden="true" className="size-4 animate-spin" />
                  ) : null}
                  {t(isHistoricalEdit ? 'meetings.historicalEdit.save' : meetingMode === 'ZOOM' || mode === 'DIRECT' ? 'meetings.scheduleNow' : 'meetings.submitRequest')}
                </Button>
              </div>
            </div>
          </footer>
        </div>
      </DialogContent>
    </Dialog>
    <ConfirmModal
      open={confirmDiscard}
      title={t('meetings.historicalEdit.discardTitle')}
      message={t('meetings.historicalEdit.discardMessage')}
      confirmText={t('meetings.historicalEdit.discard')}
      cancelText={t('common.cancel')}
      danger
      onCancel={() => setConfirmDiscard(false)}
      onConfirm={() => { setConfirmDiscard(false); onOpenChange(false) }}
    />
    </>
  )
}







