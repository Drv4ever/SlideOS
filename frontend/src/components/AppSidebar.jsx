import { useState, useEffect } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  Home,
  Library,
  Video,
  Layout,
  SlidersHorizontal,
  Plus,
  LogOut,
} from 'lucide-react'
import { getMyPresentations, getPresentationById } from '../services/presentationService'

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarInput,
  SidebarSeparator,
} from './ui/sidebar'
import { Button } from './ui/button'
import {
  Dialog,
  DialogContent,
} from './ui/dialog'
import { AuthForm } from './AuthForm'

export function AppSidebar({ onLogout }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [user, setUser] = useState(null)
  const [recentDecks, setRecentDecks] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [loadingDecks, setLoadingDecks] = useState(false)
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
  const [showAuthModal, setShowAuthModal] = useState(false)

  useEffect(() => {
    const syncUser = () => {
      try {
        const stored = localStorage.getItem('user')
        setUser(stored ? JSON.parse(stored) : null)
      } catch (e) {
        setUser(null)
      }
    }
    syncUser()
    window.addEventListener('auth-state-changed', syncUser)
    return () => window.removeEventListener('auth-state-changed', syncUser)
  }, [])

  useEffect(() => {
    const fetchDecks = async () => {
      setLoadingDecks(true)
      try {
        const response = await getMyPresentations()
        const decks = response?.data || []
        const sorted = [...decks]
          .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
          .slice(0, 5)
        setRecentDecks(sorted)
      } catch (err) {
        console.error('Failed to load recent decks in sidebar', err)
      } finally {
        setLoadingDecks(false)
      }
    }

    fetchDecks()

    const handleRefresh = () => fetchDecks()
    window.addEventListener('refresh-sidebar-decks', handleRefresh)
    return () => window.removeEventListener('refresh-sidebar-decks', handleRefresh)
  }, [location.pathname])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        const searchInput = document.getElementById('sidebar-search-input')
        if (searchInput) searchInput.focus()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const openPresentation = async (id) => {
    try {
      const response = await getPresentationById(id)
      const record = response?.data
      const content = record?.content
      if (!content) return

      if (Array.isArray(content?.editorSlides)) {
        navigate('/presentation-view', {
          state: {
            editorSlides: content.editorSlides,
            slideNotes: content.slideNotes || [],
            textAmount: content.textAmount || 'detailed',
            presentationId: record?._id || id,
            title: record?.title || 'Untitled Presentation',
            themeId: record?.theme || 'custom',
          },
        })
        return
      }

      navigate('/preview', {
        state: {
          presentation: content,
          presentationId: record?._id || id,
          title: record?.title || 'Untitled Presentation',
          themeId: record?.theme || 'cornflower',
          textAmount: content?.textAmount || 'detailed',
        },
      })
    } catch (error) {
      console.error('Failed to open presentation from sidebar:', error)
    }
  }

  const handleNewPresentation = () => {
    navigate('/create')
    window.dispatchEvent(new CustomEvent('reset-generator-state'))
  }

  const getUserInitials = () => {
    if (!user) return 'GU'
    if (user.name) {
      const parts = user.name.split(' ')
      if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase()
      return user.name.slice(0, 2).toUpperCase()
    }
    if (user.email) return user.email.slice(0, 2).toUpperCase()
    return 'GU'
  }

  const getUsername = () => {
    if (!user) return 'Guest User'
    return user.name || user.email?.split('@')[0] || 'Guest User'
  }

  const handlePresetEngineClick = (presetType) => {
    navigate('/create')
    setTimeout(() => {
      window.dispatchEvent(new CustomEvent('select-preset-engine', { detail: presetType }))
    }, 50)
  }

  const filteredDecks = recentDecks.filter(deck =>
    deck.title?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  return (
    <Sidebar collapsible="icon" variant="sidebar">
      <SidebarContent>
        {/* Logo + New Presentation (visible when expanded) */}
        <div className="flex flex-col gap-2 p-3 pb-0 group-data-[collapsible=icon]:hidden">
          <button
            onClick={() => navigate('/')}
            className="flex items-center gap-2.5 cursor-pointer py-1.5 bg-transparent border-0 text-left w-full focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:rounded-lg"
            type="button"
          >
            <div className="flex items-center gap-1.5">
              <div className="w-5 h-5 rounded-full bg-orange-500 flex items-center justify-center shadow-xs shrink-0">
                <div className="w-2.5 h-2.5 rounded-full bg-white" />
              </div>
              <div className="w-8 h-4 rounded-full bg-gradient-to-r from-orange-500 to-cyan-400 opacity-90 shadow-xs" />
            </div>
            <span className="font-semibold text-lg text-sidebar-foreground tracking-tight">
              SlideOS
            </span>
          </button>
          <Button
            onClick={handleNewPresentation}
            variant="destructive"
            size="sm"
            className="w-full gap-2"
          >
            <Plus className="w-4 h-4" data-icon="inline-start" />
            <span>New Presentation</span>
          </Button>
        </div>

        {/* Logo only for collapsed state */}
        <div className="hidden group-data-[collapsible=icon]:flex justify-center py-3">
          <button
            onClick={() => navigate('/')}
            className="w-6 h-6 rounded-full bg-orange-500 flex items-center justify-center shadow-xs cursor-pointer bg-transparent border-0 focus-visible:ring-2 focus-visible:ring-sidebar-ring"
            type="button"
            aria-label="Home"
          >
            <div className="w-3 h-3 rounded-full bg-white" />
          </button>
        </div>

        {/* Search */}
        <div className="px-2 group-data-[collapsible=icon]:hidden">
          <SidebarInput
            placeholder="Search decks..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            id="sidebar-search-input"
          />
        </div>

        <SidebarSeparator className="mx-0" />

        {/* Navigation */}
        <SidebarGroup className="bg-sidebar-accent/50 rounded-xl px-0 mx-0 w-auto group-data-[collapsible=icon]:px-2">
          <SidebarGroupLabel className="group-data-[collapsible=icon]:hidden">Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={location.pathname === '/'}
                  onClick={() => navigate('/')}
                  tooltip="Home"
                  className="transition-all duration-150"
                >
                  <Home />
                  <span>Home</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={location.pathname === '/my-presentations'}
                  onClick={() => navigate('/my-presentations')}
                  tooltip="Library"
                  className="transition-all duration-150"
                >
                  <Library />
                  <span>Library</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarSeparator className="mx-0" />

        {/* Preset Engines */}
        <SidebarGroup className="bg-sidebar-accent/50 rounded-xl px-0 mx-0 w-auto group-data-[collapsible=icon]:px-2">
          <SidebarGroupLabel className="group-data-[collapsible=icon]:hidden">Engines</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={() => handlePresetEngineClick('cinematic')}
                  tooltip="Creative Engine"
                  className="transition-all duration-150"
                >
                  <Video />
                  <span>Creative Engine</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={() => handlePresetEngineClick('poster')}
                  tooltip="Outline Planner"
                  className="transition-all duration-150"
                >
                  <Layout />
                  <span>Outline Planner</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={() => handlePresetEngineClick('realism')}
                  tooltip="Minimalist Studio"
                  className="transition-all duration-150"
                >
                  <SlidersHorizontal />
                  <span>Minimalist Studio</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarSeparator className="mx-0 group-data-[collapsible=icon]:hidden" />

        {/* Recent Decks */}
        <SidebarGroup className="bg-sidebar-accent/50 rounded-xl px-0 mx-0 w-auto group-data-[collapsible=icon]:hidden">
          <SidebarGroupLabel>Recent Slide Decks</SidebarGroupLabel>
          <SidebarGroupContent>
            {loadingDecks ? (
              <div className="px-2 text-xs text-sidebar-foreground/60 py-1">Loading...</div>
            ) : filteredDecks.length === 0 ? (
              <div className="px-2 text-xs text-sidebar-foreground/50 italic py-1">
                {searchTerm ? 'No matches found' : 'Saved blueprints coming soon.'}
              </div>
            ) : (
              <SidebarMenu>
                {filteredDecks.map((deck) => (
                  <SidebarMenuItem key={deck._id}>
                    <SidebarMenuButton
                      onClick={() => openPresentation(deck._id)}
                      size="sm"
                      className="text-xs"
                    >
                      <span className="truncate">{deck.title || 'Untitled Presentation'}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            )}
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarSeparator />
        {user ? (
          <>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  onClick={() => setShowLogoutConfirm(!showLogoutConfirm)}
                  tooltip={getUsername()}
                >
                  {user.avatar ? (
                    <img
                      src={user.avatar}
                      alt={getUsername()}
                      className="w-6 h-6 rounded-md object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-6 h-6 rounded-md bg-accent text-accent-foreground flex items-center justify-center font-bold text-xs shrink-0">
                      {getUserInitials()}
                    </div>
                  )}
                  <div className="flex flex-col overflow-hidden group-data-[collapsible=icon]:hidden">
                    <span className="text-xs font-semibold text-sidebar-foreground truncate leading-none mb-0.5">
                      {getUsername()}
                    </span>
                    <span className="text-[10px] text-sidebar-foreground/50 truncate leading-none">
                      SlideOS Cloud
                    </span>
                  </div>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>

            {showLogoutConfirm && (
              <div className="p-2 flex flex-col gap-2 border-t border-sidebar-border group-data-[collapsible=icon]:hidden">
                <span className="text-xs font-semibold text-sidebar-foreground text-center">Sign Out?</span>
                <div className="flex gap-2">
                  <Button onClick={onLogout} size="sm" variant="destructive" className="flex-1 text-xs">
                    Sign Out
                  </Button>
                  <Button
                    onClick={() => setShowLogoutConfirm(false)}
                    size="sm"
                    variant="outline"
                    className="flex-1 text-xs"
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="p-2 flex flex-col gap-2 group-data-[collapsible=icon]:hidden">
            <div className="flex items-center gap-2 px-1">
              <div className="w-6 h-6 rounded-md bg-orange-500/10 text-orange-500 flex items-center justify-center font-bold text-[10px] shrink-0">
                GU
              </div>
              <div className="flex flex-col overflow-hidden">
                <span className="text-xs font-semibold text-sidebar-foreground truncate leading-none mb-0.5">
                  Guest User
                </span>
                <span className="text-[10px] text-muted-foreground truncate leading-none">
                  Local Workspace
                </span>
              </div>
            </div>
            <Button
              onClick={() => setShowAuthModal(true)}
              variant="outline"
              size="sm"
              className="w-full text-xs h-7 border-border hover:border-orange-500/50 hover:bg-orange-500/5 gap-1.5"
            >
              <svg className="w-3 h-3" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>Sync with Google</span>
            </Button>
          </div>
        )}
      </SidebarFooter>

      {/* Dialog for Google Sign In */}
      <Dialog open={showAuthModal} onOpenChange={setShowAuthModal}>
        <DialogContent className="sm:max-w-md p-0 overflow-hidden border-border bg-card">
          <AuthForm
            isModal={true}
            onAuthSuccess={() => setShowAuthModal(false)}
            onDismiss={() => setShowAuthModal(false)}
          />
        </DialogContent>
      </Dialog>
    </Sidebar>
  )
}
