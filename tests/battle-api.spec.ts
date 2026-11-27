import { test, expect } from '@playwright/test'

// The actions write shared state and the judge spends owner credits, so none
// of them may run for a signed-out caller.
test('battle actions refuse anonymous callers', async ({ request }) => {
  for (const name of ['createBattle', 'joinBattle', 'submitVerse']) {
    const res = await request.post(`/api/actions/${name}`, { data: {} })
    expect(res.status(), name).toBe(401)
  }
})
