import express from 'express';
import authRoutes from './routes/authRoutes.ts';
import userRoutes from './routes/userRoutes.ts';
import habitRoutes from './routes/habitRoutes.ts';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { isTest } from '../env.ts';



const app = express();


app.use(helmet()); // why we use call hemlet() like this with prantheses and why in handling routes we call handler without prantheses?
app.use(cors()); //this help with handling the cors policy
app.use(express.json()); //this help with parsing the body of the request or query parameters
app.use(express.urlencoded({ extended: true })); //this help with parsing the body of the request or query parameters
app.use(morgan('dev', {
    skip: () => isTest
})); //this help with logging the requests

app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        service: 'Habit Tracker API',
    })
})

// app.post('/cake', (req, res) => {
//     console.log('cake')
//     res.send('OK')
// })

// app.get('/cake/:name/:id', (req, res) => {
//     res.json(req.params)
// })

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/habits', habitRoutes);

export { app };

export default app;