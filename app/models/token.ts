import mongoose, { Document, Types } from "mongoose"

export interface ITokens extends Document {
   userId: Types.ObjectId,
   uniqueCode: string,
   createdAt: Date,
}

export interface ITokensModel extends mongoose.Model<ITokens> {
    createToken(userId: Types.ObjectId): Promise<ITokens>
    findToken(userId: Types.ObjectId): Promise<ITokens>
    deleteToken(uniqueCode: string): Promise<void>
}

const tokenSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  uniqueCode: { type: String, required: true, unique: true },
  createdAt: {
    type: Date,
    default: Date.now,
    expires: 600,
  }
});

export const Token = mongoose.model<ITokens, ITokensModel>('Token', tokenSchema)