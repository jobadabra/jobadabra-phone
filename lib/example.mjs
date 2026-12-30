// Made-up data for the three screens, for "See an example" and a build made with EXPO_PUBLIC_EXAMPLE=1 (README). Every job, company and date here is invented; the real lists: lib/copy.mjs.
const job = (id, fit, title, company, place, mode, why, more = {}) => ({id, fit, title, company, place, mode, why, posted: '24 Dec', fits: [], check: [], about: '', link: 'https://example.com', ...more});

export const JOBS = [
  job('sre', 91, 'Site Reliability Engineer', 'Alpenglow Logistics', 'Zurich', 'Hybrid', 'Kubernetes on AWS, observability ownership and on-call leadership: a close match to your last role.', {
    fits: ['Kubernetes on AWS, your daily stack', 'Observability ownership and on-call leadership', 'Zurich, your first-choice city'],
    check: ['No salary stated', 'Go preferred, you mostly write Python'],
    about: 'You keep the logistics platform of 40 services running, lead the on-call rota of six engineers and move our monitoring to OpenTelemetry. You work with product teams on capacity, releases and incident reviews.'}),
  job('devops', 88, 'DevOps Engineer', 'Brightline Cloud', 'Europe', 'Remote', 'Terraform and Argo CD platform work; English-speaking team.', {
    fits: ['Terraform and Argo CD, as in your last two roles', 'English-speaking team'], check: ['On call one week in five'], about: 'You build the delivery platform that 30 product teams use, from Terraform modules to Argo CD.'}),
  job('cloud', 84, 'Cloud Engineer', 'Harbor Freight Data', 'Geneva', 'On-site', 'Strong AWS fit; French is a plus, not required.', {
    posted: '23 Dec', fits: ['Strong AWS fit'], check: ['French is a plus, not required'], about: 'You run the AWS accounts behind our freight data and keep their cost in hand.'}),
  job('infra', 78, 'Senior Infrastructure Engineer', 'Glacier Labs', 'Lausanne', 'Hybrid', 'Good infrastructure-as-code overlap; smaller team.', {
    posted: '22 Dec', fits: ['Good infrastructure-as-code overlap'], check: ['A team of three'], about: 'You own the infrastructure of a small research company, from the network to the build servers.'}),
];
export const SAVED = ['devops'];

/** Focus: one clear next step each. `tone`: warn = a form waits, bad = a person waits. */
export const NEXT = [
  {id: 'form', icon: 'send', tone: 'warn', title: 'Platform Engineer', lines: ['Larch Robotics', 'Open on our servers until 18:40.'], pill: 'Ready to send', button: 'Open filled form', does: 'form'},
  {id: 'reply', icon: 'chat', tone: 'bad', title: 'Reply to Northwind Robotics recruiter', lines: ['SRE · LinkedIn · Remote'], pill: 'Reply today', button: 'Open LinkedIn', does: 'https://www.linkedin.com/messaging/'},
  {id: 'meet', icon: 'mic', tone: 'bad', title: 'Prepare for Lumen Data', lines: ['Senior SRE'], pill: 'Interview Mon 08:30', button: 'Open job', does: 'job', job: job('lumen', 87, 'Senior SRE', 'Lumen Data', 'Zurich', 'Hybrid', '', {posted: '9 Dec', fits: ['Kubernetes and incident work'], about: 'You keep the data platform of a health company running.'})},
];

const row = (id, title, company, meta, more = {}) => ({id, title, company, lines: [`${company} · ${meta}`, ...(more.line ? [more.line] : [])], ...more});
const HERE = 'Finish this on your computer';
/** Applying: the desktop's four steps, each with its groups of rows. `held`: a form kept open on our server, the only kind the phone can open. */
export const STEPS = {
  filling: [{rows: [row('f1', 'Network Engineer', 'Delta Rail', 'Zurich · 88 match', {mark: ['pulse', 'Filling the form', 'info']})]}],
  needs: [
    {title: '2 jobs need just one step from you', rows: [
      row('n1', 'Data Engineer', 'Cedar Bank', 'Zurich · 89 match', {mark: ['paperclip', 'Check the file', 'warn'], held: true}),
      row('n2', 'Backend Engineer', 'Boreal Labs', 'Zurich · 90 match', {line: HERE, mark: ['key', 'Sign-in needed', 'warn']})]},
    {title: 'Answer questions', count: true, rows: [row('n3', 'Site Reliability Engineer', 'Granite Pay', 'Zurich · 92 match', {mark: ['chat', '3 questions', 'warn'], held: true})]}],
  ready: [{rows: [
    row('r1', 'Platform Engineer', 'Larch Robotics', 'Zurich · 90 match', {line: 'Open on our servers until 18:40.', held: true}),
    row('r2', 'Cloud Engineer', 'Meridian Health', 'Basel · 83 match', {line: HERE})]}],
  sent: [{rows: [row('s1', 'Release Engineer', 'Juniper Works', 'Today 08:12'), row('s2', 'Systems Engineer', 'Harbor Mobility', 'Yesterday'), row('s3', 'Support Engineer', 'Willow Rail', 'Tue'), row('s4', 'Kubernetes Engineer', 'Maple Freight', 'Mon')]}],
};

/** What Always on found beside the computer's lists (lib/copy.mjs liveOf). */
export const LIVE = {made: '24 Dec, 19:06', live: {pill: 'Live, 19:25', fresh: true,
  jobs: [{id: 'live 1', fit: 90, title: 'Senior Platform Engineer', company: 'Northwind Robotics', place: 'Zurich', mode: 'Hybrid', link: 'https://example.com'}],
  mail: [{id: 'live 2', title: 'Interview scheduled', who: 'Lumen Data · DevOps Engineer', line: 'Interview proposed · Mon 4 Jan, 10:00', tone: 'bad'}]}};
