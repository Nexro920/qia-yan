import { describe, expect, it } from 'vitest'
import { selectRecentProfiles } from './home-page'
import type { RelationshipProfile } from '../../../shared/contracts'

const profile = (id: string, updatedAt: string): RelationshipProfile => ({
  id,
  nickname: id,
  stage: 'initial',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt
})

describe('selectRecentProfiles', () => {
  it('returns the six most recently updated profiles', () => {
    const profiles = Array.from({ length: 7 }, (_, index) => profile(String(index), `2026-01-0${index + 1}T00:00:00.000Z`))
    expect(selectRecentProfiles(profiles).map((item) => item.id)).toEqual(['6', '5', '4', '3', '2', '1'])
  })

  it('keeps profiles with malformed timestamps without crashing', () => {
    expect(selectRecentProfiles([profile('valid', '2026-01-02T00:00:00.000Z'), profile('invalid', 'not-a-date')]).map((item) => item.id)).toEqual(['valid', 'invalid'])
  })
})
