import type { PointsmanApi } from '../shared/api'

declare global {
  interface Window {
    pointsman: PointsmanApi
  }
}
