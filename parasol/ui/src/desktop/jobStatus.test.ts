// Status bar for background work (flourish 96): a jobs list the app updates, and JobStatus in a
// PaneFoot showing what runs, with Cancel in its popover.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte'
import { flushSync, tick } from 'svelte'
import JobStatus from './JobStatus.svelte'
import { createJobs, jobsSummary } from './jobs.svelte'

afterEach(cleanup)

describe('jobs', () => {
	it('starts, updates and ends jobs', () => {
		const jobs = createJobs()
		const a = jobs.start({ label: 'Exporting 12 pages' })
		expect(jobsSummary(jobs.list)).toBe('Exporting 12 pages')
		a.update({ progress: 0.42 })
		expect(jobsSummary(jobs.list)).toBe('Exporting 12 pages · 42%')
		const b = jobs.start({ label: 'Syncing' })
		expect(jobsSummary(jobs.list)).toBe('2 in progress')
		a.done()
		b.done()
		expect(jobs.list).toEqual([])
		expect(jobsSummary(jobs.list)).toBe('')
	})

	it('cancels a job that can be canceled, and leaves one that can’t', () => {
		const jobs = createJobs()
		const stop = vi.fn()
		const a = jobs.start({ label: 'Importing', cancel: stop })
		const b = jobs.start({ label: 'Saving' })
		jobs.cancel(b.id)
		expect(jobs.list.map((j) => j.label)).toEqual(['Importing', 'Saving'])
		jobs.cancel(a.id)
		expect(stop).toHaveBeenCalledOnce()
		expect(jobs.list.map((j) => j.label)).toEqual(['Saving'])
	})
})

describe('JobStatus', () => {
	it('shows nothing while idle, the job while one runs, and goes when it ends', async () => {
		const jobs = createJobs()
		const { container } = render(JobStatus, { jobs })
		expect(container.querySelector('.parasol-job-status')).toBeNull()
		const job = jobs.start({ label: 'Exporting', progress: 0.5 })
		flushSync()
		expect(container.querySelector('.parasol-job-status')?.textContent?.trim()).toBe('Exporting · 50%')
		job.done()
		flushSync()
		expect(container.querySelector('.parasol-job-status')).toBeNull()
	})

	it('lists the jobs in its popover, with progress and Cancel', async () => {
		const jobs = createJobs()
		const stop = vi.fn()
		jobs.start({ label: 'Exporting', progress: 0.25, cancel: stop })
		jobs.start({ label: 'Syncing' })
		const { container } = render(JobStatus, { jobs })
		await fireEvent.click(container.querySelector('.parasol-job-status')!)
		await tick()
		const bars = screen.getAllByRole('progressbar')
		expect(bars.map((b) => b.getAttribute('aria-valuenow'))).toEqual(['25', null])
		const cancels = screen.getAllByRole('button', { name: 'Cancel' })
		expect(cancels).toHaveLength(1)
		await fireEvent.click(cancels[0])
		expect(stop).toHaveBeenCalledOnce()
		expect(jobs.list.map((j) => j.label)).toEqual(['Syncing'])
	})
})
