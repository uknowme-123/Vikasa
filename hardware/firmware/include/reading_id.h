// Vikāsa ESP32 Firmware - Reading ID Generation
// Deterministic device-side reading_id generation
// Format: VIKASA-{PLANT_ID}-B{BOOT_ID}-{MILLIS_SINCE_BOOT}-{SEQUENCE}
// Example: VIKASA-PLANT-001-B42-305000-001
// BOOT_ID is a counter persisted in NVS, so IDs stay unique across reboots
// even though MILLIS_SINCE_BOOT restarts at zero.
//
// Requirements:
// - Unique enough for repeated measurements
// - Stable format
// - Suitable for Firebase duplicate protection
// - Does not depend on random fake values
// - Not cryptographically unique (explicitly documented)

#ifndef READING_ID_H
#define READING_ID_H

#include <Arduino.h>
#include "config.h"

// Reading ID generator state
struct ReadingIdGenerator {
    uint32_t sequence_counter;
    uint32_t last_timestamp_ms;
    uint32_t boot_id;
    char plant_id[MAX_PLANT_ID_LEN + 1];
    bool initialized;
};

// Initialize the reading ID generator
void reading_id_init(ReadingIdGenerator* gen, const char* plant_id);

// Generate a new reading ID
// Returns true on success, false on failure (buffer too small)
bool reading_id_generate(ReadingIdGenerator* gen, char* buffer, size_t buffer_size);

// Set the persistent boot counter included in every ID (0 until set)
void reading_id_set_boot_id(ReadingIdGenerator* gen, uint32_t boot_id);

// Get the current sequence counter (for debugging)
uint32_t reading_id_get_sequence(const ReadingIdGenerator* gen);

// Reset the generator (e.g., on new session)
void reading_id_reset(ReadingIdGenerator* gen);

#endif // READING_ID_H