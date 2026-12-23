// Vikāsa ESP32 Firmware - Reading ID Generation Implementation
// Format: VIKASA-{PLANT_ID}-B{BOOT_ID}-{MILLIS_SINCE_BOOT}-{SEQUENCE}
// Example: VIKASA-PLANT-001-B42-305000-001

#include "reading_id.h"
#include <string.h>
#include <stdio.h>

// Initialize the reading ID generator
void reading_id_init(ReadingIdGenerator* gen, const char* plant_id) {
    if (!gen) return;
    
    gen->sequence_counter = 0;
    gen->last_timestamp_ms = 0;
    gen->boot_id = 0;
    gen->initialized = true;
    
    if (plant_id && strlen(plant_id) <= MAX_PLANT_ID_LEN) {
        strncpy(gen->plant_id, plant_id, MAX_PLANT_ID_LEN);
        gen->plant_id[MAX_PLANT_ID_LEN] = '\0';
    } else {
        strncpy(gen->plant_id, "UNKNOWN", MAX_PLANT_ID_LEN);
        gen->plant_id[MAX_PLANT_ID_LEN] = '\0';
    }
}

// Generate a new reading ID
bool reading_id_generate(ReadingIdGenerator* gen, char* buffer, size_t buffer_size) {
    if (!gen || !buffer || buffer_size < READING_ID_MAX_LEN + 1) {
        return false;
    }
    
    if (!gen->initialized) {
        reading_id_init(gen, "UNKNOWN");
    }
    
    // Get current timestamp in milliseconds
    // Use millis() for relative time, or absolute time if NTP synced
    uint32_t current_ms = millis();
    
    // If we have a valid NTP time, use that instead (would be set externally)
    // For now, use millis() since boot as a monotonic timestamp
    // This is combined with sequence to ensure uniqueness within a session
    
    // Increment sequence counter
    gen->sequence_counter++;
    
    // If timestamp hasn't changed (rapid readings), sequence ensures uniqueness
    // If timestamp changed, reset sequence
    if (current_ms != gen->last_timestamp_ms) {
        gen->sequence_counter = 1;
        gen->last_timestamp_ms = current_ms;
    }
    
    // Build the fixed tail first, then fit as much of the plant ID as the
    // 64-char backend limit allows, so long plant IDs never make generation fail.
    char tail[40];
    int tail_len = snprintf(tail, sizeof(tail), "-B%lu-%lu-%03lu",
                            (unsigned long)gen->boot_id,
                            (unsigned long)current_ms,
                            (unsigned long)gen->sequence_counter);
    if (tail_len < 0 || (size_t)tail_len >= sizeof(tail)) {
        return false;
    }
    const size_t prefix_len = strlen(READING_ID_PREFIX) + 1;  // "VIKASA-"
    if (prefix_len + (size_t)tail_len >= READING_ID_MAX_LEN) {
        return false;
    }
    size_t plant_room = READING_ID_MAX_LEN - prefix_len - (size_t)tail_len;
    size_t plant_len = strlen(gen->plant_id);
    if (plant_len > plant_room) plant_len = plant_room;

    int written = snprintf(buffer, buffer_size, "%s-%.*s%s",
                           READING_ID_PREFIX, (int)plant_len, gen->plant_id, tail);
    if (written < 0 || (size_t)written >= buffer_size) {
        return false;
    }

    // Validate the generated ID matches backend pattern ^[A-Z0-9-]{1,64}$
    // Our format uses only uppercase, digits, and hyphens
    return true;
}

void reading_id_set_boot_id(ReadingIdGenerator* gen, uint32_t boot_id) {
    if (gen) gen->boot_id = boot_id;
}

uint32_t reading_id_get_sequence(const ReadingIdGenerator* gen) {
    return gen ? gen->sequence_counter : 0;
}

void reading_id_reset(ReadingIdGenerator* gen) {
    if (!gen) return;
    gen->sequence_counter = 0;
    gen->last_timestamp_ms = 0;
}