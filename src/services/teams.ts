import pb from '@/lib/pocketbase/client'

export interface Team {
  id: string
  name: string
  description: string
  created: string
  updated: string
}

export interface TeamMember {
  id: string
  team_id: string
  user_id: string
  expand?: { user_id?: { id: string; name: string; email: string } }
  created: string
  updated: string
}

export const getTeams = () => pb.collection('teams').getFullList<Team>({ sort: '-created' })

export const createTeam = (data: { name: string; description?: string }) =>
  pb.collection('teams').create<Team>(data)

export const updateTeam = (id: string, data: Partial<{ name: string; description: string }>) =>
  pb.collection('teams').update<Team>(id, data)

export const deleteTeam = (id: string) => pb.collection('teams').delete(id)

export const getTeamMembers = (teamId: string) =>
  pb.collection('team_members').getFullList<TeamMember>({
    filter: `team_id = "${teamId}"`,
    expand: 'user_id',
  })

export const getTeamMembersForAll = () =>
  pb.collection('team_members').getFullList<TeamMember>({ expand: 'user_id' })

export const addTeamMember = (teamId: string, userId: string) =>
  pb.collection('team_members').create({ team_id: teamId, user_id: userId })

export const removeTeamMember = (id: string) => pb.collection('team_members').delete(id)
