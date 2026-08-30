/**
 * One-off generator for the synthetic patient dataset used by this prototype.
 * Run with `node server/data/generate.js` to regenerate patients.json.
 * All names, numbers, and addresses below are fictional and were invented
 * for this demo — they do not correspond to real people.
 */
const fs = require('fs');
const path = require('path');

const firstNames = [
  'James', 'Mary', 'Robert', 'Patricia', 'John', 'Jennifer', 'Michael', 'Linda',
  'William', 'Elizabeth', 'David', 'Barbara', 'Richard', 'Susan', 'Joseph', 'Jessica',
  'Thomas', 'Sarah', 'Charles', 'Karen', 'Christopher', 'Nancy', 'Daniel', 'Lisa',
  'Matthew', 'Betty', 'Anthony', 'Margaret', 'Mark', 'Sandra', 'Jonathan', 'Ashley',
  'Steven', 'Kimberly', 'Paul', 'Emily', 'Andrew', 'Donna', 'Joshua', 'Michelle',
];

const lastNames = [
  'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis',
  'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Gonzalez', 'Wilson', 'Anderson', 'Thomas',
  'Taylor', 'Moore', 'Jackson', 'Martin', 'Lee', 'Perez', 'Thompson', 'White',
  'Harris', 'Sanchez', 'Clark', 'Ramirez', 'Lewis', 'Robinson', 'Walker', 'Young',
  'Allen', 'King', 'Wright', 'Scott', 'Torres', 'Nguyen', 'Hill', 'Flores',
];

const streets = [
  'Maple St', 'Oak Ave', 'Cedar Ln', 'Pine Rd', 'Elm St', 'Birch Dr', 'Willow Way',
  'Sunset Blvd', 'Riverside Dr', 'Highland Ave', 'Chestnut St', 'Meadow Ln',
  'Lakeview Dr', 'Hillcrest Ave', 'Spring St', 'Forest Ave', 'Park Blvd', 'Third St',
];

const cities = [
  ['Springfield', 'IL', '62701'], ['Franklin', 'OH', '45005'], ['Greenville', 'SC', '29601'],
  ['Fairview', 'TX', '75069'], ['Salem', 'OR', '97301'], ['Georgetown', 'KY', '40324'],
  ['Madison', 'WI', '53703'], ['Arlington', 'VA', '22201'], ['Riverside', 'CA', '92501'],
  ['Clinton', 'IA', '52732'],
];

function pick(arr, i) { return arr[i % arr.length]; }
function rngInt(seed, min, max) {
  const x = Math.sin(seed * 999) * 10000;
  const frac = x - Math.floor(x);
  return min + Math.floor(frac * (max - min + 1));
}

function makeDob(seed) {
  const year = rngInt(seed + 1, 1935, 2015);
  const month = rngInt(seed + 2, 1, 12);
  const day = rngInt(seed + 3, 1, 28);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function makePhone(seed) {
  const area = rngInt(seed + 4, 200, 899);
  const exch = rngInt(seed + 5, 200, 899);
  const line = rngInt(seed + 6, 1000, 9999);
  return `(${area}) ${exch}-${line}`;
}

const patients = [];
let idCounter = 10001;

for (let i = 0; i < 44; i++) {
  const first = pick(firstNames, i * 3 + 1);
  const last = pick(lastNames, i * 5 + 2);
  const [city, state, zip] = pick(cities, i * 2 + 1);
  const street = pick(streets, i * 7 + 3);
  const houseNum = rngInt(i + 10, 100, 9899);
  const dob = makeDob(i * 13 + 7);
  const phone = makePhone(i * 11 + 5);
  const sexOptions = ['Female', 'Male', 'Other', 'Unspecified'];
  const sex = sexOptions[i % sexOptions.length];
  const email = `${first.toLowerCase()}.${last.toLowerCase()}${rngInt(i, 1, 99)}@fakemail-demo.test`;

  patients.push({
    id: `PT-${idCounter++}`,
    firstName: first,
    lastName: last,
    dob,
    phone,
    email,
    address: `${houseNum} ${street}`,
    city,
    state,
    zip,
    sex,
  });
}

// Intentional near-duplicate pairs to make the demo compelling.
patients.push({
  id: `PT-${idCounter++}`,
  firstName: 'Jonathan',
  lastName: 'Reyes',
  dob: '1988-04-12',
  phone: '(555) 019-2244',
  email: 'jon.reyes@fakemail-demo.test',
  address: '482 Cedar Ln',
  city: 'Springfield',
  state: 'IL',
  zip: '62701',
  sex: 'Male',
});
patients.push({
  id: `PT-${idCounter++}`,
  firstName: 'Amelia',
  lastName: 'Hart',
  dob: '1975-11-02',
  phone: '(555) 771-6630',
  email: 'amelia.hart@fakemail-demo.test',
  address: '117 Oak Ave',
  city: 'Franklin',
  state: 'OH',
  zip: '45005',
  sex: 'Female',
});
patients.push({
  id: `PT-${idCounter++}`,
  firstName: 'Marcus',
  lastName: 'Delgado',
  dob: '1960-07-23',
  phone: '(555) 402-8817',
  email: 'marcus.delgado@fakemail-demo.test',
  address: '905 Pine Rd',
  city: 'Greenville',
  state: 'SC',
  zip: '29601',
  sex: 'Male',
});

fs.writeFileSync(
  path.join(__dirname, 'patients.json'),
  JSON.stringify(patients, null, 2) + '\n'
);
console.log(`Generated ${patients.length} synthetic patients.`);
