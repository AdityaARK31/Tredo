export const stockTypes = ["Eid Stock", "Diwali Stock", "Chrismas Stock"] as const;
export type StockType = typeof stockTypes[number];
