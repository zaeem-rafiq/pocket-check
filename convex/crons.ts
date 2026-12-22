import { cronJobs } from 'convex/server'
import { internal } from './_generated/api'

const crons = cronJobs()

crons.interval('end stuck runs', { minutes: 1 }, internal.runs.reap, {})
crons.interval('forget old addresses', { hours: 1 }, internal.runs.forgetAddresses, {})

export default crons
