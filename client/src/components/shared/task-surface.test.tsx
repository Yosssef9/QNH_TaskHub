// @vitest-environment jsdom
import '@/test/setup'
import {fireEvent,render,screen} from '@testing-library/react'
import {expect,it,vi} from 'vitest'
import {taskSurfaceClick} from './task-surface'

it('opens blank task area while controls keep their own actions',()=>{
  const open=vi.fn(),toggle=vi.fn()
  render(<div role="button" onClick={taskSurfaceClick(open)} data-testid="surface"><span>Task metadata</span><button onClick={toggle}>Expand</button><input type="checkbox" aria-label="Select"/><a href="#example">Link</a></div>)
  fireEvent.click(screen.getByText('Task metadata'))
  expect(open).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByText('Expand'));fireEvent.click(screen.getByRole('checkbox'));fireEvent.click(screen.getByText('Link'))
  expect(toggle).toHaveBeenCalledTimes(1)
  expect(open).toHaveBeenCalledTimes(1)
})
