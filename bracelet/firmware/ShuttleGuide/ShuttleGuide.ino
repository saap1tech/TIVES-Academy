// Fahim USB pilot, ESP32-C3. CPU handles sensing and a 128x64 SSD1306.
#include <Arduino.h>
#include <Wire.h>
#include "face.h"
const byte HOME=4, FOCUS=5, LED=3, SDA_PIN=6, SCL_PIN=7;
byte addr=0, frame[1024], mode=0, prevRaw=255, stable=255, anchor=0;
unsigned long changed=0,lastFrame=0,lastHost=0;
char line[32]; byte used=0;
char licence[6]="";
struct Glyph { char letter; byte rows[5]; };
const Glyph glyphs[] = {
  {'A',{2,5,7,5,5}},{'C',{7,4,4,4,7}},{'D',{6,5,5,5,6}},
  {'I',{7,2,2,2,7}},{'M',{5,7,7,5,5}},{'N',{5,7,7,7,5}},
  {'R',{6,5,6,5,5}},{'S',{7,4,7,1,7}},{'U',{5,5,5,5,7}},
  {'V',{5,5,5,5,2}},{'X',{5,5,2,5,5}}
};
void command(byte val){ Wire.beginTransmission(addr);Wire.write(0x00);Wire.write(val);Wire.endTransmission(); }
void pixel(int x,int y){if(x>=0&&x<128&&y>=0&&y<64) frame[x+(y/8)*128]|=1<<(y%8);}
void drawLicence(){
  if(!licence[0])return;
  for(int i=0;licence[i];i++)for(const Glyph& glyph:glyphs)if(glyph.letter==licence[i]){
    for(int y=0;y<5;y++)for(int x=0;x<3;x++)if(glyph.rows[y]&(4>>x))pixel(83+i*5+x,53+y);
    break;
  }
}
void paint(){
  if(!addr)return;
  memset(frame,0,sizeof(frame));
  for(int p=0;p<8;p++)for(int x=0;x<64;x++)frame[p*128+x+5]=pgm_read_byte(faceBits+p*64+x);
  for(int i=0;i<5;i++){
    int h=mode==3?4+int(12*(1+sin(millis()/125.0+i))):mode==2?4+((millis()/180+i)%5)*3:mode==1?12-abs(i-2)*3:2;
    for(int x=80+7*i;x<84+7*i;x++)for(int y=32-h;y<33+h;y++)pixel(x,y);
  }
  drawLicence();
  command(0x21);command(0);command(127);command(0x22);command(0);command(7);
  for(int offset=0;offset<1024;offset+=16){
    Wire.beginTransmission(addr);Wire.write(0x40);Wire.write(frame+offset,16);Wire.endTransmission();
  }
}
void handle(){
  line[used]=0;
  if(!strcmp(line,"HELLO"))Serial.println(addr?"Fahim/1 READY OLED":"Fahim/1 READY NO_OLED");
  if(!strncmp(line,"STATE LICENCE ",14)){
    const char* name=line+14;
    if(!strcmp(name,"CVD")||!strcmp(name,"XRD")||!strcmp(name,"RAMAN")||!strcmp(name,"UVVIS")){
      snprintf(licence,sizeof(licence),"%s",name);
    }else if(!strcmp(name,"NONE"))licence[0]=0;
  }
  const char* names[]={"STATE IDLE","STATE LISTEN","STATE THINK","STATE TALK"};
  for(int i=0;i<4;i++)if(!strcmp(line,names[i])){mode=i;lastHost=millis();}
  used=0;
}
void setup(){
  pinMode(HOME,INPUT_PULLUP);pinMode(FOCUS,INPUT_PULLUP);pinMode(LED,OUTPUT);
  Serial.begin(115200);Wire.begin(SDA_PIN,SCL_PIN);Wire.setClock(400000);
  for(byte a:{0x3c,0x3d}){Wire.beginTransmission(a);if(Wire.endTransmission()==0){addr=a;break;}}
  if(addr){
    const byte init[]={0xae,0xd5,0x80,0xa8,0x3f,0xd3,0,0x40,0x8d,0x14,0x20,0,0xa1,0xc8,0xda,0x12,0x81,0x50,0xd9,0xf1,0xdb,0x40,0xa4,0xa6,0xaf};
    for(byte c:init)command(c);
  }
}
void loop(){
  while(Serial.available()){char c=Serial.read();if(c=='\n')handle();else if(c!='\r'&&used<sizeof(line)-1)line[used++]=c;}
  unsigned long now=millis();byte raw=(!digitalRead(HOME)?1:0)|(!digitalRead(FOCUS)?2:0);
  if(raw!=prevRaw){prevRaw=raw;changed=now;}
  if(now-changed>=30&&raw!=stable){
    stable=raw;
    if(raw==3){anchor=0;Serial.println("FAULT");}
    if(raw==1||raw==2){if(anchor&&raw!=anchor)Serial.println(raw==2?"SLIDE FOCUS":"SLIDE HOME");anchor=raw;}
  }
  if(now-lastHost>9000)mode=0;
  digitalWrite(LED,mode==3?((now/280)%2):mode==1);
  if(now-lastFrame>=140){lastFrame=now;paint();}
}
