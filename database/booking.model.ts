import { Schema, model, models, Document, Types } from 'mongoose';

export interface BookingDocument extends Document {
  eventId: Types.ObjectId;
  email: string;
  createdAt: Date;
  updatedAt: Date;
}

const emailRegex: RegExp = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i;

const BookingSchema = new Schema<BookingDocument>(
  {
    eventId: { type: Schema.Types.ObjectId, ref: 'Event', required: true, index: true }, // index for faster lookups
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      validate: { validator: (v: string) => emailRegex.test(v), message: 'Invalid email' },
    },
  },
  { timestamps: true, versionKey: false }
);

// Pre-save: verify referenced Event exists; ensures referential integrity
BookingSchema.pre('save', async function (next) {
  try {
    // Only re-check if new or eventId changed
    if (this.isNew || this.isModified('eventId')) {
      const EventModel = this.model('Event');
      const exists = await EventModel.exists({ _id: this.eventId });
      if (!exists) return next(new Error('Referenced event does not exist'));
    }
    next();
  } catch (err) {
    next(err as Error);
  }
});

export const Booking = (models.Booking as ReturnType<typeof model<BookingDocument>> | undefined) || model<BookingDocument>('Booking', BookingSchema);
