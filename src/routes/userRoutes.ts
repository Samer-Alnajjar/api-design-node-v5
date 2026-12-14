import {Router} from 'express';

const router = Router();

router.get('/', (req, res) => {
    res.status(200).json({message: 'users list'})
})

router.get('/:id', (req, res) => {
    res.status(200).json({message: `user ${req.params.id}`})
})

router.put('/:id', (req, res ) => {
    res.status(200).json({message: `user ${req.params.id} updated`})
})

router.delete('/:id', (req, res ) => {
    res.status(200).json({message: `user ${req.params.id} deleted`})
})

export default router;