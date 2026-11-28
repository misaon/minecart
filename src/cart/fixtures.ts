import { box2d } from 'littlejsengine';

interface RawModule {
  getPointer(object: unknown): number;
}

interface RawFixture {
  SetSensor(sensor: boolean): void;
}

export const fixturePointer = (fixture: unknown): number =>
  fixture ? (box2d.instance as RawModule).getPointer(fixture) : 0;

export const setFixtureSensor = (fixture: unknown, sensor: boolean): void => {
  (fixture as RawFixture).SetSensor(sensor);
};
