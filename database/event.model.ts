import { Schema, model, models, Document } from 'mongoose';

// Strongly typed Event document
export interface EventDocument extends Document {
  title: string;
  slug: string;
  description: string;
  overview: string;
  image: string;
  venue: string;
  location: string;
  date: string; // normalized to YYYY-MM-DD
  time: string; // normalized to HH:mm (24h)
  mode: string; // online | offline | hybrid (free-form string)
  audience: string;
  agenda: string[];
  organizer: string;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

// Basic, URL-friendly slug generator
const slugify = (input: string): string =>
  input
    .toLowerCase()
    .trim()
    .replace(/['”’“]/g, '') // drop quotes
    .replace(/[^a-z0-9]+/g, '-') // non-alnum -> '-'
    .replace(/^-+|-+$/g, ''); // trim leading/trailing '-'

const pad2 = (n: number) => (n < 10 ? `0${n}` : String(n));

// Normalize time to 24h HH:mm; accepts "HH:mm", "HH:mm:ss", or 12h with AM/PM
const normalizeTime = (raw: string): string => {
  const value = raw.trim();
  const ampm = value.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AP]M)$/i);
  if (ampm) {
    let h = parseInt(ampm[1], 10);
    const m = parseInt(ampm[2], 10);
    const mer = ampm[4].toUpperCase();
    if (h < 1 || h > 12 || m < 0 || m > 59) throw new Error('Invalid time');
    if (mer === 'AM') h = h === 12 ? 0 : h;
    if (mer === 'PM') h = h === 12 ? 12 : h + 12;
    return `${pad2(h)}:${pad2(m)}`;
  }
  const h24 = value.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (h24) {
    const h = parseInt(h24[1], 10);
    const m = parseInt(h24[2], 10);
    if (h < 0 || h > 23 || m < 0 || m > 59) throw new Error('Invalid time');
    return `${pad2(h)}:${pad2(m)}`;
  }
  throw new Error('Invalid time format');
};

const nonEmptyArrayOfStrings = {
  validator: (arr: unknown): boolean =>
    Array.isArray(arr) && arr.length > 0 && arr.every((s) => typeof s === 'string' && s.trim().length > 0),
  message: '{PATH} must be a non-empty array of non-empty strings',
};

const EventSchema = new Schema<EventDocument>(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, index: true }, // unique index for stable URLs
    description: { type: String, required: true, trim: true },
    overview: { type: String, required: true, trim: true },
    image: { type: String, required: true, trim: true },
    venue: { type: String, required: true, trim: true },
    location: { type: String, required: true, trim: true },
    date: { type: String, required: true, trim: true }, // normalized in pre-save
    time: { type: String, required: true, trim: true }, // normalized in pre-save
    mode: { type: String, required: true, trim: true },
    audience: { type: String, required: true, trim: true },
    agenda: { type: [String], required: true, validate: nonEmptyArrayOfStrings, set: (arr: string[]) => arr.map((s) => s.trim()) },
    organizer: { type: String, required: true, trim: true },
    tags: { type: [String], required: true, validate: nonEmptyArrayOfStrings, set: (arr: string[]) => arr.map((s) => s.trim().toLowerCase()) },
  },
  { timestamps: true, versionKey: false }
);

// Pre-save: generate slug (only when title changes) and normalize date/time
EventSchema.pre('save', async function (next) {
  try {
    // Slug generation: only if title is new/modified
    if (this.isNew || this.isModified('title')) {
      const base = slugify(this.title);
      if (!base) return next(new Error('Title cannot be empty'));

      // Ensure slug uniqueness by suffixing -1, -2, ... when needed
      let candidate = base;
      let i = 1;
      const EventModel = this.model<EventDocument>('Event');
      while (await EventModel.exists({ slug: candidate, _id: { $ne: this._id } })) {
        candidate = `${base}-${i++}`;
      }
      this.slug = candidate;
    }

    // Date normalization: ensure ISO date (YYYY-MM-DD)
    const d = new Date(this.date);
    if (Number.isNaN(d.getTime())) return next(new Error('Invalid date'));
    this.date = d.toISOString().slice(0, 10);

    // Time normalization: HH:mm 24-hour
    this.time = normalizeTime(this.time);

    // Final sanity checks for required string fields (non-empty after trim)
    const requiredStringFields: Array<keyof EventDocument> = [
      'title',
      'description',
      'overview',
      'image',
      'venue',
      'location',
      'mode',
      'audience',
      'organizer',
    ];
    for (const key of requiredStringFields) {
      const val = (this as unknown as Record<string, unknown>)[key];
      if (typeof val !== 'string' || val.trim().length === 0) {
        return next(new Error(`${String(key)} is required`));
      }
    }

    next();
  } catch (err) {
    next(err as Error);
  }
});

export const Event = (models.Event as ReturnType<typeof model<EventDocument>> | undefined) || model<EventDocument>('Event', EventSchema);
