import mongoose, { Document, Types } from "mongoose"

export interface ITokens extends Document {
   userId: Types.ObjectId,
   uniqueCode: string,
   createdAt: Date,
}

export interface INote extends Document {
   userId: Types.ObjectId,
   originalText: string,
   taskName: string,
   category: string,
   dueDate: Date,
   status: string,
   isNotified: boolean,
   createdAt: Date,
   updatedAt: Date,
}

export interface INoteModel extends mongoose.Model<INote> {
    createNote(userId: Types.ObjectId): Promise<INote>
    findNote(userId: Types.ObjectId): Promise<INote>
    deleteNote(uniqueCode: string): Promise<void>
}

const noteSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  originalText: { type: String, required: true },
  taskName: { type: String, required: true },    
  category: { type: String, default: 'Uncategorized' }, 
  dueDate: { type: Date, default: null },
  status: { 
    type: String, 
    enum: ['pending', 'completed', 'cancelled'], 
    default: 'pending' 
  },
  isNotified: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

export const Note = mongoose.model<INote, INoteModel>('Note', noteSchema)