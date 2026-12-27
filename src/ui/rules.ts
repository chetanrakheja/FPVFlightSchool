import { h } from './dom';

const link = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener' }, text);
/** Facts from the gazetted Drone Rules, 2021 (G.S.R. 589(E)). Rule numbers are given so a reader can check them. */
export function rulesPage(): HTMLElement[] {
  const row = (a: string, b: string, c: string) => h('tr', {}, h('th', { scope: 'row' }, a), h('td', {}, b), h('td', {}, c));
  const zone = (color: string, t: string) => h('span', {}, h('span', { class: 'zone', style: `background:${color}` }), t);
  return [
    h('h2', {}, 'Flying for real in India'),
    h('p', {}, 'The simulator needs no licence. A real drone does need some care. This is a short guide for students, not legal advice. It follows the Drone Rules, 2021. Check Digital Sky and DGCA for changes before you fly.'),
    h('h3', {}, 'Before every flight'),
    h('ol', { class: 'how' },
      h('li', {}, 'Look up your location on the Digital Sky airspace map. This is mandatory (rule 21).'),
      h('li', {}, 'Stay clear of people, property and every manned aircraft (rules 26 and 29).'),
      h('li', {}, 'Keep the drone within sight. When you wear goggles, have a friend beside you who watches it and the sky. The 2021 rules say nothing specific about FPV goggles, so take the careful reading.')),
    h('h3', {}, 'Airspace'),
    h('div', { class: 'table' }, h('table', {}, h('tbody', {},
      h('tr', {}, h('th', { scope: 'row' }, zone('#2f9e5b', 'Green')), h('td', {}, 'No permission needed up to 120 m (400 ft). Between 8 and 12 km from an operational airport the limit is 60 m (200 ft).')),
      h('tr', {}, h('th', { scope: 'row' }, zone('#f1b81c', 'Yellow')), h('td', {}, 'Permission from air traffic control. The air above a green zone\'s limit is also yellow.')),
      h('tr', {}, h('th', { scope: 'row' }, zone('#d92b1c', 'Red')), h('td', {}, 'Only with permission from the Central Government. Police can also declare a temporary red zone for up to 96 hours.')),
    ))),
    h('p', {}, 'One place has its own rule. The official website of the Taj Mahal says that drone cameras are strictly prohibited inside and around it. The map in this game is the only way to fly there.'),
    h('h3', {}, 'What your drone needs'),
    h('div', { class: 'table' }, h('table', {},
      h('thead', {}, h('tr', {}, h('th', {}, 'Class'), h('th', {}, 'Registration number (UIN)'), h('th', {}, 'Pilot certificate'))),
      h('tbody', {},
        row('Nano, up to 250 g', 'Rule 14 asks for one and lists no nano exemption. Many websites say otherwise, so confirm with DGCA.', 'Not needed'),
        row('Micro, above 250 g to 2 kg', 'Needed', 'Not needed when you fly for non-commercial purposes'),
        row('Small and larger, above 2 kg', 'Needed', 'Needed')))),
    h('p', { class: 'small muted mt' }, 'A typical 5-inch FPV drone is micro. A tiny whoop is nano. Recognised schools and colleges have wider exemptions for research on their own premises in a green zone (rule 42).'),
    h('h3', {}, 'Does practice here count towards a DGCA certificate?'),
    h('p', {}, 'No. Only a DGCA-authorised training organisation can train you for a certificate (rule 37). You must be 18 to 65 and have passed class 10 (rule 33). Many of our lessons follow the rotorcraft exercises in the DGCA syllabus, so you will arrive prepared. The matching code is shown in each lesson.'),
    h('h3', {}, 'Sources'),
    h('ul', { class: 'watch' },
      h('li', {}, link('https://egazette.gov.in/WriteReadData/2021/229221.pdf', 'Drone Rules, 2021 in the Gazette of India')),
      h('li', {}, link('https://digitalsky.dgca.gov.in/', 'Digital Sky: airspace map and permissions')),
      h('li', {}, link('https://digitalsky.dgca.gov.in/assets/files/DTC-02-of-2022-Syllabus.pdf', 'DGCA training circular 02 of 2022: syllabus')),
      h('li', {}, link('https://www.tajmahal.gov.in/dos-and-donts.aspx', 'Taj Mahal, official website: Dos and Don’ts'))),
    h('p', { class: 'small muted mt' }, 'Checked in December 2026. A new Civil Drone Bill was published as a draft in September 2025. We found no sign that it had become law.'),
  ];
}
