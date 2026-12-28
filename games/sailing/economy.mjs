// Shared income values; wallets and draft settlement are owned by the room.
export const goldValues=Object.freeze({box:100,pickup:10,completion:100,roll:100});

export function redeemGold(carryIn,collectedGold){
  const completionGold=goldValues.completion,available=carryIn+collectedGold+completionGold;
  const total=Math.floor(available/goldValues.roll),spent=total*goldValues.roll;
  return {carryIn,collectedGold,completionGold,available,spent,total,carryOver:available-spent};
}
