import { z } from 'zod';
export const emailSchema = z
  .string()
  .trim()
  .email()
  .max(254)
  .transform((v) => v.toLowerCase());
export const addressSchema = z.object({
  recipient: z.string().trim().min(2).max(100),
  line1: z.string().trim().min(3).max(150),
  line2: z.string().trim().max(150).default(''),
  city: z.string().trim().min(2).max(100),
  postcode: z
    .string()
    .trim()
    .max(10)
    .transform((v) => v.toUpperCase())
    .refine((v) => /^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/.test(v), 'Enter a UK postcode'),
  phone: z
    .string()
    .trim()
    .min(7)
    .max(25)
    .regex(/^[+\d\s()-]+$/),
});
export const checkoutSchema = z.object({
  items: z
    .array(z.object({ productId: z.uuid(), quantity: z.number().int().min(1).max(99) }))
    .min(1)
    .max(30),
  address: addressSchema,
  deliveryDate: z.iso.date(),
  idempotencyKey: z.uuid(),
});
export const productSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1).max(150),
  description: z.string().max(2000),
  price_pence: z.number().int().positive().max(1000000),
  category_id: z.uuid().nullable(),
  image_path: z
    .string()
    .max(500)
    .refine(
      (v) => /^\/images\/[a-z-]+\.svg$/.test(v) || /^products\/[\w/-]+\.(png|jpg|webp)$/.test(v),
      'Use a supplied illustration or uploaded image'
    ),
  ingredients: z.string().max(2000),
  allergens: z.string().max(1000),
  dietary: z.array(z.string().max(50)).max(10),
  active: z.boolean(),
});
export const deliverySchema = z.object({
  enabled: z.boolean(),
  postcode_prefixes: z
    .array(
      z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z]{1,2}\d[A-Z\d]?$/)
    )
    .max(100),
  fee_pence: z.number().int().min(0).max(100000),
  minimum_pence: z.number().int().min(0).max(100000),
  delivery_days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  cutoff: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  lead_days: z.number().int().min(0).max(30),
  reservation_minutes: z.number().int().min(5).max(120),
  instructions: z.string().max(2000),
});
