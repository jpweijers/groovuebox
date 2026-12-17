export const TIME_DIVISIONS = ['1/4', '1/8', '1/8T', '1/16'] as const

export type TimeDivision = (typeof TIME_DIVISIONS)[number]
