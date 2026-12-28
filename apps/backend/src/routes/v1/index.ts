import express, { Router } from "express"
const routing: Router = express.Router();

// v1 routes imports
import userRoutes from "./user.route"
import courseRoutes from "./course.route"
import bootcampRoutes from "./bootcamp.route"
import courseProgress from "./course.progress.route"
import transactionRoutes from "./trasactions.route";
import tweetsRoutes from "./twitter.route"
import notesRoutes from "./notes.route"
import recordingsRoutes from "./recordings.route"
import scheduleRoutes from "./schedule.route"
import homeworkRoutes from "./homework.route"
import resourcesRoutes from "./resources.route"
import downloadsRoutes from "./downloads.route"
import discussionsRoutes from "./discussions.route"
import adminRoutes from "./admin.route"
import aiRoutes from "./ai.route"

// v1 routes
routing.use('/api/v1/admin', adminRoutes)
routing.use('/api/v1/ai', aiRoutes)
routing.use('/api/v1/users', userRoutes)
routing.use('/api/v1/courses', courseRoutes)
routing.use('/api/v1/bootcamps', bootcampRoutes)
routing.use('/api/v1/course-progress', courseProgress)
routing.use('/api/v1/transactions', transactionRoutes)
routing.use('/api/v1/tweets', tweetsRoutes)
routing.use('/api/v1/notes', notesRoutes)
routing.use('/api/v1/recordings', recordingsRoutes)
routing.use('/api/v1/schedule', scheduleRoutes)
routing.use('/api/v1/homework', homeworkRoutes)
routing.use('/api/v1/resources', resourcesRoutes)
routing.use('/api/v1/downloads', downloadsRoutes)
routing.use('/api/v1/discussions', discussionsRoutes)

export default routing