// Fahim Reflector and Mirage, ESP32-C3 Super Mini + SSD1306 128x64 I2C.
#include <Arduino.h>
#include <Wire.h>
#include "face.h"

constexpr byte SWITCH_PIN = 4, OPTIC_PIN = 5, UPWARD_PIN = 10, SDA_PIN = 6, SCL_PIN = 7;
// OLED is mounted so a normal view from the thumb tab reads upright.
// Reflection reverses that view vertically. For a board rotated 180°, swap both.
constexpr bool FLIP_X = false, FLIP_Y = true;
constexpr uint32_t DEBOUNCE_MS = 60, ARM_MS = 350, HOST_TIMEOUT_MS = 9000;
byte address = 0, frame[1024], voice = 0, tier = 1;
char station[6] = "LAB", licence[6] = "", line[32];
byte used = 0;
bool overflow = false, rawPressed = false, pressed = false, visible = false, linked = false, aerial = false, upward = false;
uint32_t rawSince = 0, linkedAt = 0, lastHost = 0, lastFrame = 0;

struct Glyph { char letter; byte rows[5]; };
const Glyph glyphs[] = {
  {'A',{2,5,7,5,5}}, {'B',{6,5,6,5,6}}, {'C',{7,4,4,4,7}},
  {'D',{6,5,5,5,6}}, {'E',{7,4,6,4,7}}, {'F',{7,4,6,4,4}},
  {'H',{5,5,7,5,5}}, {'I',{7,2,2,2,7}}, {'K',{5,5,6,5,5}},
  {'L',{4,4,4,4,7}}, {'M',{5,7,7,5,5}}, {'N',{5,7,7,7,5}},
  {'O',{7,5,5,5,7}}, {'P',{6,5,6,4,4}}, {'R',{6,5,6,5,5}},
  {'S',{7,4,7,1,7}}, {'T',{7,2,2,2,2}}, {'U',{5,5,5,5,7}},
  {'V',{5,5,5,5,2}}, {'W',{5,5,7,7,5}}, {'X',{5,5,2,5,5}},
  {'Y',{5,5,2,2,2}}
};

void command(byte value) {
  Wire.beginTransmission(address);
  Wire.write(0);
  Wire.write(value);
  Wire.endTransmission();
}

void pixel(byte x, byte y) {
  // Two parallel mirrors preserve orientation. The upward lens then inverts both axes.
  if (aerial ? !FLIP_X : FLIP_X) x = 127 - x;
  if (aerial && !upward ? !FLIP_Y : FLIP_Y) y = 63 - y;
  frame[(y / 8) * 128 + x] |= 1 << (y % 8);
}

void label(byte x, byte y, const char* value, byte scale = 1) {
  for (; *value; value++, x += 4 * scale) {
    for (const Glyph& glyph : glyphs) {
      if (glyph.letter != *value) continue;
      for (byte r = 0; r < 5; ++r)
        for (byte c = 0; c < 3; ++c)
          if (glyph.rows[r] & (4 >> c))
            for (byte dy = 0; dy < scale; ++dy)
              for (byte dx = 0; dx < scale; ++dx)
                pixel(x + c * scale + dx, y + r * scale + dy);
      break;
    }
  }
}

void paint(uint32_t now) {
  memset(frame, 0, sizeof(frame));
  const byte portrait = aerial ? 44 : 64, left = aerial ? 16 : 0;
  const byte top = (64 - portrait) / 2, column = aerial ? 65 : 69;
  for (byte y = 0; y < portrait; ++y) {
    const byte sourceY = y * 64 / portrait;
    for (byte x = 0; x < portrait; ++x) {
      const byte bits = pgm_read_byte(faceBits + (sourceY / 8) * 64 + x * 64 / portrait);
      if (bits & (1 << (sourceY % 8))) pixel(left + x, top + y);
    }
  }
  const char* modes[] = {"LEARN", "PRACTICE", "PROTOCOL", "CHALLENGE"};
  const char* states[] = {"READY", "LISTEN", "THINK", "TALK"};
  label(column, 5, "FAHIM");
  label(column, 17, station, 2);
  label(column, 33, modes[tier - 1]);
  label(column, 43, states[voice]);
  if (licence[0]) {
    label(column, 55, "PASS");
    label(column + 20, 55, licence);
  }
  for (byte i = 0; i < (aerial ? 1 : 3); ++i) {
    const byte h = voice ? 1 + (now / 145 + i) % 4 : 1;
    for (byte j = 0; j < h; ++j) pixel((aerial ? 109 : 113) + i * 4, 47 - j);
  }
  for (byte value : {0x21, 0, 127, 0x22, 0, 7}) command(value);
  for (uint16_t offset = 0; offset < sizeof(frame); offset += 16) {
    Wire.beginTransmission(address);
    Wire.write(0x40);
    Wire.write(frame + offset, 16);
    Wire.endTransmission();
  }
}

bool isOneOf(const char* value, const char* const options[], byte count) {
  for (byte i = 0; i < count; ++i)
    if (!strcmp(value, options[i])) return true;
  return false;
}

void handle(uint32_t now) {
  line[used] = '\0';
  if (!strcmp(line, "HELLO")) {
    if (!linked) linkedAt = now;
    linked = true;
    lastHost = now;
    Serial.print(address ? "Fahim/2 READY OLED " : "Fahim/2 READY NO_OLED ");
    Serial.println(upward ? "UPWARD" : aerial ? "AERIAL" : "REFLECTOR");
    return;
  }
  if (!linked) return;
  const char* states[] = {"STATE IDLE", "STATE LISTEN", "STATE THINK", "STATE TALK"};
  for (byte i = 0; i < 4; ++i) {
    if (!strcmp(line, states[i])) {
      voice = i;
      lastHost = now;
      return;
    }
  }
  if (!strncmp(line, "STATE LICENCE ", 14)) {
    const char* value = line + 14;
    const char* options[] = {"CVD", "XRD", "RAMAN", "UVVIS"};
    if (isOneOf(value, options, 4)) strcpy(licence, value);
    if (!strcmp(value, "NONE")) licence[0] = '\0';
  }
  if (!strncmp(line, "STATE BENCH ", 12)) {
    char code[6], extra;
    int newTier;
    const char* options[] = {"LAB", "CVD", "ALD", "RAMAN", "XRD", "SEM",
                             "FTIR", "UVVIS", "SOLAR", "WIND", "BAT", "HEAT"};
    if (sscanf(line + 12, "%5s %d %c", code, &newTier, &extra) == 2 &&
        newTier >= 1 && newTier <= 4 && isOneOf(code, options, 12)) {
      strcpy(station, code);
      tier = newTier;
    }
  }
}

void setup() {
  pinMode(SWITCH_PIN, INPUT_PULLUP);
  pinMode(OPTIC_PIN, INPUT_PULLUP);
  pinMode(UPWARD_PIN, INPUT_PULLUP);
  aerial = digitalRead(OPTIC_PIN) == LOW;
  upward = aerial && digitalRead(UPWARD_PIN) == LOW;
  pressed = rawPressed = digitalRead(SWITCH_PIN) == LOW;
  visible = !aerial && !pressed;
  rawSince = millis();
  Serial.begin(115200);
  Wire.begin(SDA_PIN, SCL_PIN);
  Wire.setClock(400000);
  for (byte candidate : {0x3c, 0x3d}) {
    Wire.beginTransmission(candidate);
    if (Wire.endTransmission() == 0) {
      address = candidate;
      break;
    }
  }
  if (address) {
    const byte init[] = {0xae,0xd5,0x80,0xa8,0x3f,0xd3,0,0x40,0x8d,0x14,
                         0x20,0,0xa1,0xc8,0xda,0x12,0x81,0xcf,0xd9,0xf1,
                         0xdb,0x40,0xa4,0xa6};
    for (byte value : init) command(value);
    if (visible) { paint(millis()); command(0xaf); }
  }
}

void loop() {
  const uint32_t now = millis();
  while (Serial.available()) {
    const char c = Serial.read();
    if (c == '\n') {
      if (!overflow) handle(now);
      used = 0;
      overflow = false;
    } else if (c != '\r') {
      if (used < sizeof(line) - 1) line[used++] = c;
      else overflow = true;
    }
  }
  if (linked && now - lastHost > HOST_TIMEOUT_MS) {
    linked = false;
    strcpy(station, "LAB");
    licence[0] = '\0';
    voice = 0;
    tier = 1;
  }
  const bool down = digitalRead(SWITCH_PIN) == LOW;
  if (down != rawPressed) {
    rawPressed = down;
    rawSince = now;
  }
  if (down != pressed && now - rawSince >= DEBOUNCE_MS) {
    pressed = down;
    if (!aerial || down) {
      visible = aerial ? !visible : !down;
      if (linked && now - linkedAt >= ARM_MS)
        Serial.println(visible ? "SLIDE FOCUS" : "SLIDE HOME");
      if (address) {
        if (visible) paint(now);
        command(visible ? 0xaf : 0xae);
      }
    }
  }
  if (address && visible && now - lastFrame >= 140) {
    lastFrame = now;
    paint(now);
  }
}
