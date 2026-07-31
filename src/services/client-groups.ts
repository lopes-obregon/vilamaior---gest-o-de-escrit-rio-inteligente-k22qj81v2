import pb from '@/lib/pocketbase/client'

export interface ClientGroup {
  id: string
  name: string
  description: string
  created: string
  updated: string
}

export interface GroupMember {
  id: string
  group_id: string
  client_id: string
  is_responsavel_financeiro?: boolean
  expand?: { client_id?: { id: string; name: string; email: string } }
  created: string
  updated: string
}

export const getClientGroups = () =>
  pb.collection('client_groups').getFullList<ClientGroup>({ sort: '-created' })

export const createClientGroup = (data: { name: string; description?: string }) =>
  pb.collection('client_groups').create<ClientGroup>(data)

export const updateClientGroup = (
  id: string,
  data: Partial<{ name: string; description: string }>,
) => pb.collection('client_groups').update<ClientGroup>(id, data)

export const deleteClientGroup = (id: string) => pb.collection('client_groups').delete(id)

export const getGroupMembers = (groupId: string) =>
  pb.collection('group_members').getFullList<GroupMember>({
    filter: `group_id = "${groupId}"`,
    expand: 'client_id',
  })

export const getGroupMembersForAll = () =>
  pb.collection('group_members').getFullList<GroupMember>({ expand: 'client_id' })

export const addGroupMember = (groupId: string, clientId: string) =>
  pb.collection('group_members').create({ group_id: groupId, client_id: clientId })

export const removeGroupMember = (id: string) => pb.collection('group_members').delete(id)

export const setFinancialResponsible = (groupMemberId: string) =>
  pb.collection('group_members').update(groupMemberId, { is_responsavel_financeiro: true })
