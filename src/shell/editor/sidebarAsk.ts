/** Lets Ctrl+K open the sidebar's own menus and dialogs (Add tool, Work together, Project look, Backups, Git sync). */
import { create } from 'zustand'

export type SidebarAsk = 'add' | 'share' | 'look' | 'backups' | 'git'

export const useSidebarAsk = create<{ ask: SidebarAsk | null }>()(() => ({ ask: null }))
export const askSidebar = (ask: SidebarAsk) => useSidebarAsk.setState({ ask })
