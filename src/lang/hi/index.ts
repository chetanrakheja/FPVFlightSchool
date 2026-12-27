import build from './build';
import career from './career';
import coach from './coach';
import control from './control';
import controller from './controller';
import friends from './friends';
import jobs from './jobs';
import lessons from './lessons';
import menu from './menu';
import modes from './modes';
import race from './race';
import rules from './rules';
import taj from './taj';

/** Hindi. A new file with texts is added here. */
/** Every day the course gets a name of two words. */
const [first, second] = ['Morning Happy Royal Sunny Purple Lucky Silver Golden Green Red Blue Early Bright Jolly Clever Brave', 'Mango Kite Peacock Monsoon Tiger Lotus Rickshaw Cricket Banyan River Falcon Lantern Coconut Chilli Elephant Comet'].map((l) => l.split(' ') as (keyof typeof race)[]);
const days = Object.fromEntries(first.flatMap((a) => second.map((b) => [`${a} ${b}`, `${race[a]} ${race[b]}`])));

export default { ...days, ...lessons, ...control, ...coach, ...jobs, ...menu, ...modes, ...race, ...friends, ...build, ...controller, ...rules, ...career, ...taj };
