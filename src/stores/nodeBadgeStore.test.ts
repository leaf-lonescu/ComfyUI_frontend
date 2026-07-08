import { createTestingPinia } from '@pinia/testing'
import { setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'
import { computed } from 'vue'

import type { BadgeData } from '@/types/badgeData'
import { toNodeId } from '@/types/nodeId'
import type { UUID } from '@/utils/uuid'

import { useNodeBadgeStore } from './nodeBadgeStore'

const graphA: UUID = 'graph-a'
const graphB: UUID = 'graph-b'
const node1 = toNodeId(1)
const node2 = toNodeId(2)

function badge(kind: BadgeData['kind'], text: string): BadgeData {
  return { kind, text }
}

describe('useNodeBadgeStore', () => {
  beforeEach(() => {
    setActivePinia(createTestingPinia({ stubActions: false }))
  })

  it('orders rows by kind (core, credits), not insertion', () => {
    const store = useNodeBadgeStore()
    store.registerNode(graphA, node1)
    store.setBadgesOfKind(graphA, node1, 'credits', [badge('credits', '$0.04')])
    store.setBadgesOfKind(graphA, node1, 'core', [badge('core', '#1')])

    expect(store.getBadges(graphA, node1).map((b) => b.kind)).toEqual([
      'core',
      'credits'
    ])
  })

  it('replaces only the written kind, preserving other kinds', () => {
    const store = useNodeBadgeStore()
    store.registerNode(graphA, node1)
    store.setBadgesOfKind(graphA, node1, 'core', [badge('core', '#1')])
    store.setBadgesOfKind(graphA, node1, 'credits', [badge('credits', '$0.02')])

    store.setBadgesOfKind(graphA, node1, 'credits', [
      badge('credits', '$0.04'),
      badge('credits', '$0.06')
    ])

    const rows = store.getBadges(graphA, node1)
    expect(rows.map((b) => b.text)).toEqual(['#1', '$0.04', '$0.06'])
  })

  it('recomputes reads when a kind is rewritten', () => {
    const store = useNodeBadgeStore()
    store.registerNode(graphA, node1)
    store.setBadgesOfKind(graphA, node1, 'core', [badge('core', '#1')])

    const texts = computed(() =>
      store.getBadges(graphA, node1).map((b) => b.text)
    )
    expect(texts.value).toEqual(['#1'])

    store.setBadgesOfKind(graphA, node1, 'core', [badge('core', '#1 beta')])

    expect(texts.value).toEqual(['#1 beta'])
  })

  it('registers a node with no rows and lists it', () => {
    const store = useNodeBadgeStore()
    store.registerNode(graphA, node1)

    expect(store.registeredNodeIds(graphA)).toEqual([node1])
    expect(store.getBadges(graphA, node1)).toEqual([])
    expect(store.registeredNodeIds(graphB)).toEqual([])
  })

  it('tracks registration changes reactively', () => {
    const store = useNodeBadgeStore()
    store.registerNode(graphA, node1)

    const ids = computed(() => store.registeredNodeIds(graphA))
    expect(ids.value).toEqual([node1])

    store.registerNode(graphA, node2)
    expect(ids.value).toEqual([node1, node2])

    store.unregisterNode(graphA, node2)
    expect(ids.value).toEqual([node1])
  })

  it('unregisters a node without touching its neighbours', () => {
    const store = useNodeBadgeStore()
    store.registerNode(graphA, node1)
    store.registerNode(graphA, node2)
    store.setBadgesOfKind(graphA, node1, 'core', [badge('core', 'a')])
    store.setBadgesOfKind(graphA, node2, 'core', [badge('core', 'b')])

    store.unregisterNode(graphA, node1)

    expect(store.getBadges(graphA, node1)).toEqual([])
    expect(store.registeredNodeIds(graphA)).toEqual([node2])
    expect(store.getBadges(graphA, node2)).toHaveLength(1)
  })

  it('refuses row writes for unregistered nodes', () => {
    const store = useNodeBadgeStore()

    store.setBadgesOfKind(graphA, node1, 'core', [badge('core', '#1')])

    expect(store.registeredNodeIds(graphA)).toEqual([])
    expect(store.getBadges(graphA, node1)).toEqual([])
  })

  it('does not resurrect a node unregistered mid-flight', () => {
    const store = useNodeBadgeStore()
    store.registerNode(graphA, node1)
    store.setBadgesOfKind(graphA, node1, 'core', [badge('core', '#1')])

    store.unregisterNode(graphA, node1)
    store.setBadgesOfKind(graphA, node1, 'core', [badge('core', '#1')])

    expect(store.registeredNodeIds(graphA)).toEqual([])
  })

  it('scopes buckets by graph', () => {
    const store = useNodeBadgeStore()
    store.registerNode(graphA, node1)
    store.registerNode(graphB, node1)
    store.setBadgesOfKind(graphA, node1, 'core', [badge('core', 'a')])
    store.setBadgesOfKind(graphB, node1, 'core', [badge('core', 'b')])

    store.clearGraph(graphB)

    expect(store.getBadges(graphA, node1)).toHaveLength(1)
    expect(store.getBadges(graphB, node1)).toEqual([])
  })
})
