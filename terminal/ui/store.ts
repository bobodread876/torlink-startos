// Per-render snapshot. No callbacks, process stdin, shell, or external search backend.
import {createContext, useContext} from 'react'
export const Session = createContext(null)
export const useStore = () => useContext(Session)
export const useQueueItems = q => q.active
export const useQueueHistory = q => q.history
export const useSeeds = q => q.seeds
export const useSquareCorners = () => false
export const CATEGORIES = [
  {key:'add',label:'Add torrent'}, {key:'storage',label:'Storage'}, {key:'help',label:'Keys'}
]
