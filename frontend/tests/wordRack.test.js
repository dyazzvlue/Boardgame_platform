import assert from 'node:assert/strict'
import test from 'node:test'
import { reconcileRack } from '../src/components/games/wordRack.js'

test('discarding a chosen duplicate keeps the other copy in its arranged position', () => {
  const order = [2, 1, 0, 3]
  const before = [...'春风春雨']
  assert.deepEqual(reconcileRack(order, before, [...'风春雨'], [0]), [1, 0, 2])
  assert.deepEqual(reconcileRack(order, before, [...'春风雨'], [2]), [1, 0, 2])
})

test('melds remove submitted letters and draws or splits append in server order', () => {
  assert.deepEqual(reconcileRack([2, 0, 3, 1], [...'春风花雨'], [...'花雨'], [0, 1]), [0, 1])
  assert.deepEqual(reconcileRack([1, 0], [...'花雨'], [...'花雨春风'], []), [1, 0, 2, 3])
})