import * as transport from './transport.js';
import * as irrigation from './irrigation.js';
import * as sorter from './sorter.js';
import * as furnace from './furnace-control.js';

// Each actuator consumes one input. The circuit owns the previous signal
// level, while the device owns its settings and any work in progress.
export const machines = {
  lift:transport, cart:transport, belt:transport,
  pump:irrigation, water:irrigation, harvest:irrigation, sorter, furnace,
};
export const machineNames = {
  lift:'Лифт', cart:'Вагонетка', belt:'Конвейер', pump:'Насос',
  water:'Полив', harvest:'Сбор', sorter:'Сортировка', furnace:'Печь',
};
