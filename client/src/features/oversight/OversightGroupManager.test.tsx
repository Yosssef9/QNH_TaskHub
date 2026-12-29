// @vitest-environment jsdom
import '@/test/setup'
import {render,screen,waitFor,within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {QueryClient,QueryClientProvider} from '@tanstack/react-query'
import {MemoryRouter} from 'react-router'
import {beforeEach,it,expect,vi} from 'vitest'
import {i18n} from '@/i18n'
import {OversightGroupManager} from './OversightGroupManager'
import {getOversightAdminData} from './oversight.api'
vi.mock('./oversight.api',()=>({getOversightAdminData:vi.fn(),saveOversightGroup:vi.fn(),deleteOversightGroup:vi.fn()}))
vi.mock('@/features/auth/hooks/use-current-user',()=>({useCurrentUser:()=>({data:{user:{userId:1}}})}))
beforeEach(async()=>{await i18n.changeLanguage('en');vi.mocked(getOversightAdminData).mockResolvedValue({groups:[],users:[{userId:1,userName:'Exact employee',userCode:'2101'},{userId:2,userName:'Different employee',userCode:'21010'},{userId:3,userName:'Employee 2101',userCode:'3101'}]})})
it('matches the full employee code, adds only that user, and collapses the results',async()=>{
  const user=userEvent.setup()
  render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><MemoryRouter><OversightGroupManager/></MemoryRouter></QueryClientProvider>)
  await screen.findByText('No oversight groups have been created.')
  await user.click(screen.getAllByRole('button',{name:'New group'})[0]!)
  const dialog=screen.getByRole('dialog')
  const search=within(dialog).getByPlaceholderText('Search by name or employee code')
  await user.type(search,'2101')
  const option=await within(dialog).findByRole('option',{name:/Exact employee/})
  expect(within(dialog).queryByRole('option',{name:/Different employee/})).not.toBeInTheDocument()
  expect(within(dialog).queryByRole('option',{name:/Employee 2101/})).not.toBeInTheDocument()
  await user.click(option)
  await waitFor(()=>expect(within(dialog).queryByRole('option',{name:/Exact employee/})).not.toBeInTheDocument(),{timeout:5000})
  expect(within(dialog).getByText('Exact employee')).toBeInTheDocument()
})
