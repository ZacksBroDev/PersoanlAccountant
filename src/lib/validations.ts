import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const csvRowSchema = z.object({
  Date: z.string().transform((val) => {
    const date = new Date(val);
    if (isNaN(date.getTime())) {
      throw new Error(`Invalid date: ${val}`);
    }
    return date;
  }),
  Description: z.string().min(1, 'Description is required'),
  Amount: z.string().transform((val) => {
    const amount = parseFloat(val.replace(/[,$]/g, ''));
    if (isNaN(amount)) {
      throw new Error(`Invalid amount: ${val}`);
    }
    return amount;
  }),
});

export const categorySchema = z.object({
  name: z.string().min(1, 'Name is required').max(100),
  parentId: z.string().nullable().optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Invalid color format').optional(),
  icon: z.string().max(50).nullable().optional(),
  isIncome: z.boolean().optional(),
});

export const budgetSchema = z.object({
  categoryId: z.string().min(1, 'Category is required'),
  month: z.string().transform((val) => {
    const date = new Date(val + '-01');
    if (isNaN(date.getTime())) {
      throw new Error(`Invalid month: ${val}`);
    }
    return date;
  }),
  plannedAmount: z.number().positive('Amount must be positive'),
  notes: z.string().max(500).nullable().optional(),
});

export const merchantSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  defaultCategoryId: z.string().nullable().optional(),
  isSubscription: z.boolean().optional(),
});

export const merchantAliasSchema = z.object({
  merchantId: z.string().min(1),
  rawDescription: z.string().min(1),
});

// Rule condition types
export const ruleConditionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('description_contains'),
    value: z.string().min(1),
    caseSensitive: z.boolean().optional(),
  }),
  z.object({
    type: z.literal('description_regex'),
    value: z.string().min(1),
  }),
  z.object({
    type: z.literal('amount_range'),
    min: z.number().optional(),
    max: z.number().optional(),
  }),
  z.object({
    type: z.literal('direction'),
    value: z.enum(['income', 'expense']),
  }),
  z.object({
    type: z.literal('category_is_null'),
  }),
  z.object({
    type: z.literal('merchant_is_null'),
  }),
]);

export const ruleActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('set_merchant'),
    merchantId: z.string().min(1),
  }),
  z.object({
    type: z.literal('set_category'),
    categoryId: z.string().min(1),
  }),
  z.object({
    type: z.literal('add_tag'),
    tagId: z.string().min(1),
  }),
]);

export const ruleSchema = z.object({
  name: z.string().min(1, 'Name is required').max(200),
  priority: z.number().int().min(0).max(1000),
  enabled: z.boolean(),
  conditions: z.array(ruleConditionSchema).min(1, 'At least one condition is required'),
  actions: z.array(ruleActionSchema).min(1, 'At least one action is required'),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CSVRowInput = z.infer<typeof csvRowSchema>;
export type CategoryInput = z.infer<typeof categorySchema>;
export type BudgetInput = z.infer<typeof budgetSchema>;
export type MerchantInput = z.infer<typeof merchantSchema>;
export type MerchantAliasInput = z.infer<typeof merchantAliasSchema>;
export type RuleCondition = z.infer<typeof ruleConditionSchema>;
export type RuleAction = z.infer<typeof ruleActionSchema>;
export type RuleInput = z.infer<typeof ruleSchema>;
