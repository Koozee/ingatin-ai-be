import mongoose, { Document } from "mongoose"

export interface IConversation extends Document {
   whatsappNumber: string,
   messages: Array<{role: string, content: string, timestamp: Date}>,
   updatedAt: Date,
}

export interface IConversationModel extends mongoose.Model<IConversation> {
    createConversation(whatsappNumber: string): Promise<IConversation>
    findConversation(whatsappNumber: string): Promise<IConversation>
    updateConversation(whatsappNumber: string, message: {role: string, content: string}): Promise<IConversation>
    deleteConversation(whatsappNumber: string): Promise<void>
}

const conversationSchema = new mongoose.Schema({
  whatsappNumber: { type: String, required: true, index: true },
  messages: [{
    role: { type: String, enum: ['user', 'assistant'] },
    content: { type: String },
    timestamp: { type: Date, default: Date.now }
  }],
  updatedAt: { type: Date, default: Date.now }
});

export const Conversation = mongoose.model<IConversation, IConversationModel>('Conversation', conversationSchema)