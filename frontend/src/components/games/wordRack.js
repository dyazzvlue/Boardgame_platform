export function reconcileRack(order, previous, hand, submitted) {
  const available = hand.map((_, index) => index)
  const retained = new Map()
  const priority = order.filter(index => !submitted.includes(index)).concat(submitted)
  for (const index of priority) {
    const match = available.findIndex(next => hand[next] === previous[index])
    if (match !== -1) retained.set(index, available.splice(match, 1)[0])
  }
  return order.filter(index => retained.has(index)).map(index => retained.get(index)).concat(available)
}