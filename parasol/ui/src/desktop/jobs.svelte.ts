/**
 * Background work the app is doing (flourish 96, status bar for background work): an export, a
 * sync, an import. The app starts a job, updates its progress and ends it; JobStatus, in a
 * PaneFoot, shows what's running and lets you cancel it. One list per app (or per window).
 *
 *   export const jobs = createJobs()
 *   const job = jobs.start({ label: 'Exporting 12 pages', cancel: () => controller.abort() })
 *   job.update({ progress: 0.4 })
 *   job.done()
 */

export type JobInput = {
	/** What it's doing, as a short sentence: "Exporting 12 pages". */
	label: string
	/** A line under it: the file it's on, "4 of 12". */
	detail?: string
	/** 0 to 1; left out while it can't tell (an indeterminate bar). */
	progress?: number
	/** Stops it. Without one, the job has no Cancel button. */
	cancel?: () => void
}

export type Job = JobInput & { id: number }

export type JobHandle = {
	id: number
	update: (patch: Partial<JobInput>) => void
	/** It finished (or failed): it leaves the list. */
	done: () => void
}

export class JobList {
	list = $state<Job[]>([])
	#next = 1

	start(input: JobInput): JobHandle {
		const id = this.#next++
		this.list.push({ ...input, id })
		return {
			id,
			update: (patch) => {
				const job = this.list.find((j) => j.id === id)
				if (job) Object.assign(job, patch)
			},
			done: () => this.#remove(id),
		}
	}

	/** Cancels a job: runs its `cancel` and takes it off the list. */
	cancel(id: number) {
		const job = this.list.find((j) => j.id === id)
		if (!job?.cancel) return
		job.cancel()
		this.#remove(id)
	}

	#remove(id: number) {
		const at = this.list.findIndex((j) => j.id === id)
		if (at >= 0) this.list.splice(at, 1)
	}
}

export const createJobs = () => new JobList()

/** The status bar's words for what's running: the one job's label, or how many. */
export function jobsSummary(list: readonly Job[]): string {
	if (list.length === 0) return ''
	if (list.length === 1) {
		const [job] = list
		return job.progress === undefined ? job.label : `${job.label} · ${Math.round(job.progress * 100)}%`
	}
	return `${list.length} in progress`
}
