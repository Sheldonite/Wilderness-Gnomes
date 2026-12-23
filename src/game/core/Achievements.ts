import type { MarketProfile } from './MarketProfile';

function garmentCount(profile: MarketProfile): number {
  return Object.values(profile.newnan.garments).filter(rank => rank > 0).length;
}

/** Use permanent receipts so eating a meal or spending a rock never takes a picture down. */
export function storySteps(profile: MarketProfile) {
  const { newnan } = profile;
  return [
    { id: 'run', done: profile.settledRuns.length > 0 },
    { id: 'badge', done: newnan.badges.length > 0 },
    { id: 'garment', done: garmentCount(profile) > 0 },
    { id: 'meal', done: newnan.mealsPacked > 0 },
    { id: 'ornament', done: newnan.ornaments.length > 0 }
  ] as const;
}

export function isStoryComplete(profile: MarketProfile): boolean {
  return storySteps(profile).every(step => step.done);
}

export function achievements(profile: MarketProfile) {
  const { newnan } = profile;
  const steps = storySteps(profile);
  const paintings = [
    {
      id: 'home', name: 'Homeward', current: profile.settledRuns.length, goal: 1,
      hint: 'Finish your first run in the woods.',
      note: 'I put in that little glint of brass without thinking. Kit leaned in so close to see the key that the paint got on his nose.'
    },
    {
      id: 'camp', name: 'First Watch', current: newnan.badges.length, goal: 1,
      hint: 'Claim a badge at the Wilderness Survival Club.',
      note: 'The new scouts kept asking for the time. You showed them how to tell it by the stars.'
    },
    {
      id: 'stitch', name: 'Fine Thread', current: garmentCount(profile), goal: 1,
      hint: 'Buy a garment at Thimble & Thread.',
      note: 'The last inch of gold thread went into your hem. I had to paint the rest of it from memory.'
    },
    {
      id: 'meal', name: 'Still Warm', current: newnan.mealsPacked, goal: 1,
      hint: 'Pack a meal at Opera House Kitchen.',
      note: 'I was halfway through painting breakfast when you packed it up. Those crumbs are all I had to work with.'
    },
    {
      id: 'lathe', name: 'First Turn', current: newnan.ornaments.length, goal: 1,
      hint: 'Buy a wooden ornament from Vince on Market Day.',
      note: 'Vince let me keep a curl of wood from his lathe. I tucked it behind this frame.'
    },
    {
      id: 'chime', name: 'High Noon', current: steps.filter(step => step.done).length, goal: steps.length,
      hint: 'Finish a run, claim a badge, buy a garment, pack a meal and take home an ornament.',
      note: 'When the courthouse clock struck twelve, every pigeon in Newnan took flight. I had to start the sky all over again.'
    },
    {
      id: 'geode', name: 'Deep Light', current: profile.collectedRocks.length, goal: 3,
      hint: 'Collect three rare rocks across your runs.',
      note: 'Wren held a stone up to the lamp. For a heartbeat the whole square was violet.'
    },
    {
      id: 'chest', name: 'Keepsakes', current: profile.discoveredTreasures.length, goal: 3,
      hint: 'Discover three different treasures for Wren’s journal.',
      note: 'I went looking for a hinge in Wren’s shop and came out with three stories and a very old moth.'
    },
    {
      id: 'ridge', name: 'The Ridge', current: newnan.bestLevel, goal: 10,
      hint: 'Reach level 10 in one run.',
      note: 'Up here the pine trees look like brushstrokes. You can just make out the road home.'
    },
    {
      id: 'fireflies', name: 'Fireflies', current: newnan.kills, goal: 100,
      hint: 'Defeat 100 foes across your runs.',
      note: 'Each time you cleared a little more of the path, another light came on in the grass.'
    },
    {
      id: 'chief', name: 'The Chief', current: newnan.bosses, goal: 1,
      hint: 'Defeat your first woodland boss.',
      note: 'The Squirrel Chief wanted a portrait, too. He insisted I paint him before the battle.'
    },
    {
      id: 'crown', name: 'Royal Rest', current: newnan.victories, goal: 1,
      hint: 'Defeat King Rumbles and win a run.',
      note: 'I could feel him snoring through the floorboards. It was the first quiet afternoon we’d had in weeks.'
    }
  ] as const;
  return paintings.map(painting => ({ ...painting, earned: painting.current >= painting.goal }));
}

export type Achievement = ReturnType<typeof achievements>[number];
