#!/usr/bin/bash
# Measure the native binary inside the PID namespace. Only stderr carries timing.
TIMEFORMAT='arena-native-cpu %3U %3S %3R'
time /agent "$@"
