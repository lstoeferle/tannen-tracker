export type TourStatus = 'planned' | 'active' | 'finished'
export type StopStatus = 'pending' | 'current' | 'visited' | 'skipped'

export interface Coordinates {
  latitude: number
  longitude: number
}

export interface TourStop extends Coordinates {
  id: number
  label: string
  status: StopStatus
}

export interface LocationFix extends Coordinates {
  accuracyMeters: number | null
  /** Unix milliseconds. */
  recordedAt: number
}

export interface TourSummary {
  id: number
  name: string
  plannedDate: string
  plannedTime: string | null
  status: TourStatus
}

export interface GuestTour extends Omit<TourSummary, 'id'> {
  groupSize: number | null
  stops: TourStop[]
  currentStopId: number | null
  nextStopId: number | null
  sharing: boolean
  location: LocationFix | null
}

export type GuestTourResponse =
  | (GuestTour & { status: 'planned' | 'active' })
  | (Pick<GuestTour, 'name' | 'groupSize'> & { status: 'finished' })

export interface AdminTour extends GuestTour {
  id: number
  revision: number
  otherActiveTour: Pick<TourSummary, 'id' | 'name'> | null
  canUndoStart: boolean
  canUndoAdvance: boolean
  sharePath: string | null
  shareExpiresAt: number | null
  /** Unix milliseconds, or null for tours created before this was recorded. */
  createdAt: number | null
  startedAt: number | null
  finishedAt: number | null
}

export type TourAction = 'start' | 'undo-start' | 'advance' | 'undo-advance' | 'skip' | 'finish'
