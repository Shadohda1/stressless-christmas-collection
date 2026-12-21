import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLocal, localParts } from '../public/clock.mjs';

const exactCases = [
  ['Denver winter', 'America/Denver', '2024-01-15', '12:34', '2024-01-15T19:34:00.000Z'],
  ['Denver summer', 'America/Denver', '2024-07-15', '12:34', '2024-07-15T18:34:00.000Z'],
  ['Denver midnight', 'America/Denver', '2024-01-15', '00:00', '2024-01-15T07:00:00.000Z'],
  ['Denver previous local day', 'America/Denver', '2024-07-14', '23:59', '2024-07-15T05:59:00.000Z'],
  ['quarter-hour offset', 'Asia/Kathmandu', '2024-01-15', '00:15', '2024-01-14T18:30:00.000Z'],
  ['leap day', 'UTC', '2024-02-29', '23:59', '2024-02-29T23:59:00.000Z'],
  ['minimum year', 'UTC', '2020-01-01', '00:00', '2020-01-01T00:00:00.000Z'],
  ['maximum year', 'UTC', '2100-12-31', '23:59', '2100-12-31T23:59:00.000Z'],
  ['minimum local year, preceding UTC year', 'Pacific/Kiritimati', '2020-01-01', '00:00', '2019-12-31T10:00:00.000Z'],
  ['maximum local year, following UTC year', 'America/Denver', '2100-12-31', '23:59', '2101-01-01T06:59:00.000Z'],

  ['Denver before spring gap', 'America/Denver', '2024-03-10', '01:59', '2024-03-10T08:59:00.000Z'],
  ['Denver after spring gap', 'America/Denver', '2024-03-10', '03:00', '2024-03-10T09:00:00.000Z'],
  ['Denver before repeated hour', 'America/Denver', '2024-11-03', '00:59', '2024-11-03T06:59:00.000Z'],
  ['Denver after repeated hour', 'America/Denver', '2024-11-03', '02:00', '2024-11-03T09:00:00.000Z'],

  ['Lord Howe before spring gap', 'Australia/Lord_Howe', '2024-10-06', '01:59', '2024-10-05T15:29:00.000Z'],
  ['Lord Howe after spring gap', 'Australia/Lord_Howe', '2024-10-06', '02:30', '2024-10-05T15:30:00.000Z'],
  ['Lord Howe before repeated half-hour', 'Australia/Lord_Howe', '2024-04-07', '01:29', '2024-04-06T14:29:00.000Z'],
  ['Lord Howe after repeated half-hour', 'Australia/Lord_Howe', '2024-04-07', '02:00', '2024-04-06T15:30:00.000Z']
];

for (const [name, zone, date, time, utc] of exactCases) {
  test(name, () => {
    const expected = Date.parse(utc);
    assert.equal(resolveLocal(date, time, zone), expected);
    assert.deepEqual(localParts(expected, zone), { date, time });
  });
}

function assertRangeError(action, message) {
  assert.throws(action, (error) => {
    assert.ok(error instanceof RangeError);
    assert.match(error.message, message);
    return true;
  });
}

const gaps = [
  ['America/Denver', '2024-03-10', ['02:00', '02:15', '02:59']],
  ['Australia/Lord_Howe', '2024-10-06', ['02:00', '02:15', '02:29']]
];

for (const [zone, date, times] of gaps) {
  test(`${zone}: skipped wall times are nonexistent`, () => {
    for (const time of times) {
      assertRangeError(
        () => resolveLocal(date, time, zone),
        /^Nonexistent local time /
      );
    }
  });
}

const repetitions = [
  [
    'America/Denver',
    '2024-11-03',
    [
      ['01:00', '2024-11-03T07:00:00.000Z', '2024-11-03T08:00:00.000Z'],
      ['01:30', '2024-11-03T07:30:00.000Z', '2024-11-03T08:30:00.000Z'],
      ['01:59', '2024-11-03T07:59:00.000Z', '2024-11-03T08:59:00.000Z']
    ]
  ],
  [
    'Australia/Lord_Howe',
    '2024-04-07',
    [
      ['01:30', '2024-04-06T14:30:00.000Z', '2024-04-06T15:00:00.000Z'],
      ['01:45', '2024-04-06T14:45:00.000Z', '2024-04-06T15:15:00.000Z'],
      ['01:59', '2024-04-06T14:59:00.000Z', '2024-04-06T15:29:00.000Z']
    ]
  ]
];

for (const [zone, date, cases] of repetitions) {
  test(`${zone}: repeated wall times are ambiguous`, () => {
    for (const [time, firstUtc, secondUtc] of cases) {
      assertRangeError(
        () => resolveLocal(date, time, zone),
        /^Ambiguous local time /
      );
      for (const utc of [firstUtc, secondUtc]) {
        assert.deepEqual(localParts(Date.parse(utc), zone), { date, time });
      }
    }
  });
}

test('rejects impossible Gregorian dates rather than normalizing them', () => {
  for (const date of [
    '2023-02-29',
    '2100-02-29',
    '2024-02-30',
    '2024-04-31',
    '2024-01-00',
    '2024-01-32',
    '2024-00-01',
    '2024-13-01'
  ]) {
    assertRangeError(() => resolveLocal(date, '12:00', 'UTC'), /^Invalid date /);
  }
});

test('rejects years outside the inclusive 2020–2100 range', () => {
  for (const date of ['0000-01-01', '2019-12-31', '2101-01-01', '9999-12-31']) {
    assertRangeError(
      () => resolveLocal(date, '00:00', 'UTC'),
      /supported year range is 2020-2100/
    );
  }
});

test('requires strict string YYYY-MM-DD dates', () => {
  for (const date of [
    undefined, null, 20240101, {}, [],
    '', '2024-1-01', '2024-01-1', '24-01-01',
    '02024-01-01', '+2024-01-01', '2024/01/01',
    ' 2024-01-01', '2024-01-01 ', '2024-01-01\n',
    '2024-01-01T00:00:00Z'
  ]) {
    assertRangeError(
      () => resolveLocal(date, '00:00', 'UTC'),
      /expected strict YYYY-MM-DD/
    );
  }
});

test('requires strict string 24-hour HH:mm times', () => {
  for (const time of [
    undefined, null, 1200, {}, [],
    '', '0:00', '00:0', '000:00', '12:000',
    '12:00:00', '12:00Z', '12:00 PM',
    ' 12:00', '12:00 ', '12:00\n', '12.00'
  ]) {
    assertRangeError(
      () => resolveLocal('2024-01-01', time, 'UTC'),
      /expected strict 24-hour HH:mm/
    );
  }
});

test('rejects out-of-range hours and minutes', () => {
  for (const time of ['24:00', '23:60', '99:00', '00:99']) {
    assertRangeError(
      () => resolveLocal('2024-01-01', time, 'UTC'),
      /hours must be 00-23 and minutes 00-59/
    );
  }
});

test('both exports reject unknown or unsupported zones', () => {
  for (const zone of [
    undefined, null, 0, {}, [],
    '', 'Not/A_Real_Zone', ' America/Denver', 'America/Denver ',
    'Z', '+05:45', '-07:00'
  ]) {
    assertRangeError(
      () => resolveLocal('2024-01-01', '12:00', zone),
      /Unknown or unsupported IANA time zone/
    );
    assertRangeError(
      () => localParts(Date.parse('2024-01-01T12:00:00.000Z'), zone),
      /Unknown or unsupported IANA time zone/
    );
  }
});

test('localParts requires finite numeric epoch milliseconds', () => {
  for (const epoch of [undefined, null, '0', 0n, {}, [], NaN, Infinity, -Infinity]) {
    assertRangeError(
      () => localParts(epoch, 'UTC'),
      /expected a finite number/
    );
  }
});

test('localParts rejects finite epochs beyond the Date range', () => {
  for (const epoch of [-8_640_000_000_000_001, 8_640_000_000_000_001]) {
    assertRangeError(
      () => localParts(epoch, 'UTC'),
      /outside the supported date range/
    );
  }
});

test('localParts omits seconds without rounding to the next minute', () => {
  assert.deepEqual(
    localParts(Date.parse('2024-01-15T06:59:59.999Z'), 'America/Denver'),
    { date: '2024-01-14', time: '23:59' }
  );
  assert.deepEqual(
    localParts(Date.parse('2024-01-15T07:00:00.000Z'), 'America/Denver'),
    { date: '2024-01-15', time: '00:00' }
  );
});
