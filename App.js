import React, { useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity, StatusBar, ScrollView, SafeAreaView } from "react-native";
import * as Location from "expo-location";

const ORANGE = "#FF8A24";
const MUTED = "#8993A2";
const CARD = "#171D26";
const BORDER = "#29313D";

const cardinal = (d) => d == null || !Number.isFinite(d) ? "--" : ["N","NE","E","SE","S","SW","W","NW"][Math.round(d / 45) % 8];
const coord = (n) => Number.isFinite(n) ? n.toFixed(5) : "--";

export default function App() {
  const locationSub = useRef(null);
  const headingSub = useRef(null);
  const [speed, setSpeed] = useState(0);
  const [coords, setCoords] = useState(null);
  const [heading, setHeading] = useState(null);
  const [accuracy, setAccuracy] = useState(null);
  const [gpsState, setGpsState] = useState("CONECTANDO");
  const [error, setError] = useState("");
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    let alive = true;
    async function startGPS() {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!alive) return;
        if (permission.status !== "granted") {
          setGpsState("SIN PERMISO");
          setError("Activa el permiso de ubicación para utilizar el GPS.");
          return;
        }
        setGpsState("BUSCANDO SEÑAL");
        locationSub.current = await Location.watchPositionAsync({
          accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 1
        }, ({ coords: c }) => {
          setCoords({ latitude: c.latitude, longitude: c.longitude });
          setSpeed(Math.max(0, Math.round((c.speed || 0) * 3.6)));
          setAccuracy(c.accuracy);
          if (Number.isFinite(c.heading) && c.heading >= 0) setHeading(c.heading);
          setGpsState("GPS ACTIVO");
          setError("");
        });
        try {
          headingSub.current = await Location.watchHeadingAsync((v) => {
            const d = v.trueHeading >= 0 ? v.trueHeading : v.magHeading;
            if (Number.isFinite(d)) setHeading(d);
          });
        } catch (_) {}
      } catch (_) {
        if (alive) { setGpsState("ERROR GPS"); setError("No se ha podido iniciar el GPS. Comprueba los permisos."); }
      }
    }
    startGPS();
    return () => { alive = false; locationSub.current?.remove(); headingSub.current?.remove(); };
  }, []);

  const gpsGood = gpsState === "GPS ACTIVO";
  return (
    <SafeAreaView style={s.safe}>
      <StatusBar barStyle="light-content" backgroundColor="#0D1117" />
      <ScrollView contentContainerStyle={s.page} showsVerticalScrollIndicator={false}>
        <View style={s.header}>
          <View><Text style={s.brand}>DETECT <Text style={{color:ORANGE}}>GPS</Text></Text><Text style={s.kicker}>ASISTENTE DE CONDUCCIÓN</Text></View>
          <View style={s.pill}><View style={[s.dot,{backgroundColor:gpsGood?"#39D98A":ORANGE}]} /><Text style={s.pillText}>{gpsState}</Text></View>
        </View>

        <View style={s.speedCard}>
          <Text style={s.label}>VELOCIDAD ACTUAL</Text>
          <View style={s.speedLine}><Text style={s.speed}>{speed}</Text><Text style={s.unit}>km/h</Text></View>
          <View style={s.rule} />
          <View style={s.speedFooter}><Text style={s.small}>LECTURA GPS EN DIRECTO</Text><Text style={s.orangeSmall}>{accuracy ? `± ${Math.round(accuracy)} m` : "PRECISIÓN --"}</Text></View>
        </View>

        <View style={s.columns}>
          <View style={s.infoCard}><Text style={s.label}>RUMBO</Text><Text style={s.compass}>{cardinal(heading)}</Text><Text style={s.orangeValue}>{heading == null ? "--°" : `${Math.round(heading)}°`}</Text><Text style={s.hint}>ORIENTACIÓN</Text></View>
          <View style={s.infoCard}><Text style={s.label}>RADAR PRÓXIMO</Text><View style={s.radarIcon}><Text style={s.radarBang}>!</Text></View><Text style={s.radarTitle}>Sin datos</Text><Text style={s.hint}>BASE DE RADARES PENDIENTE</Text></View>
        </View>

        <View style={s.alertCard}>
          <View style={s.alertHeader}><Text style={s.label}>SISTEMA DE AVISOS</Text><View style={[s.tag,armed&&s.tagOn]}><Text style={[s.tagText,armed&&{color:ORANGE}]}>{armed?"ACTIVADO":"EN ESPERA"}</Text></View></View>
          <Text style={s.alertTitle}>Avisos inteligentes de carretera</Text>
          <Text style={s.description}>Voz a 500 m del radar y pitidos progresivos al aproximarte. Sin avisos de exceso de velocidad.</Text>
          <TouchableOpacity activeOpacity={0.85} style={[s.button,armed&&s.stopButton]} onPress={()=>setArmed(v=>!v)}><Text style={s.buttonText}>{armed?"DETENER AVISADOR":"INICIAR AVISADOR"}</Text></TouchableOpacity>
          <Text style={s.disclaimer}>El avisador todavía no está conectado a una base de radares.</Text>
        </View>

        <View style={s.dataCard}>
          <Text style={s.label}>DATOS DE POSICIÓN</Text>
          {[[ "LATITUD",coord(coords?.latitude) ],[ "LONGITUD",coord(coords?.longitude) ],[ "PRECISIÓN GPS",accuracy?`${Math.round(accuracy)} m`:"--" ]].map(([k,v])=><View key={k} style={s.dataRow}><Text style={s.dataLabel}>{k}</Text><Text style={s.dataValue}>{v}</Text></View>)}
          {!!error&&<Text style={s.error}>{error}</Text>}
        </View>
        <Text style={s.footer}>DETECT GPS  ·  CONDUCE CON ATENCIÓN</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe:{flex:1,backgroundColor:"#0D1117"}, page:{paddingHorizontal:18,paddingTop:16,paddingBottom:30},
  header:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",marginBottom:22},
  brand:{color:"#F7F8FA",fontSize:25,fontWeight:"900",letterSpacing:1.5},kicker:{color:MUTED,fontSize:9,letterSpacing:2.2,marginTop:4},
  pill:{flexDirection:"row",alignItems:"center",backgroundColor:"#1A222C",borderRadius:20,paddingHorizontal:11,paddingVertical:8,borderWidth:1,borderColor:BORDER},
  dot:{width:7,height:7,borderRadius:4,marginRight:7},pillText:{color:"#DCE2E9",fontSize:9,fontWeight:"800",letterSpacing:0.7},
  speedCard:{backgroundColor:CARD,borderRadius:22,borderWidth:1,borderColor:BORDER,padding:22,alignItems:"center",marginBottom:13},
  label:{color:MUTED,fontSize:10,fontWeight:"800",letterSpacing:1.6},speedLine:{flexDirection:"row",alignItems:"baseline",marginTop:5},
  speed:{color:"#FFF",fontSize:92,lineHeight:104,fontWeight:"800",letterSpacing:-4},unit:{color:ORANGE,fontSize:17,fontWeight:"700",marginLeft:9},
  rule:{height:1,backgroundColor:BORDER,alignSelf:"stretch",marginTop:10,marginBottom:12},speedFooter:{flexDirection:"row",justifyContent:"space-between",alignSelf:"stretch"},
  small:{color:MUTED,fontSize:9,letterSpacing:0.8},orangeSmall:{color:ORANGE,fontSize:9,fontWeight:"800"},
  columns:{flexDirection:"row",gap:12,marginBottom:13},infoCard:{flex:1,minHeight:155,backgroundColor:CARD,borderRadius:18,borderWidth:1,borderColor:BORDER,padding:15,alignItems:"center"},
  compass:{color:"#FFF",fontSize:34,fontWeight:"800",marginTop:12},orangeValue:{color:ORANGE,fontSize:14,fontWeight:"700"},
  hint:{color:MUTED,fontSize:8,letterSpacing:1,marginTop:8,textAlign:"center"},radarIcon:{width:34,height:34,borderRadius:17,borderWidth:2,borderColor:ORANGE,alignItems:"center",justifyContent:"center",marginTop:12},
  radarBang:{color:ORANGE,fontWeight:"900",fontSize:20},radarTitle:{color:"#FFF",fontSize:14,fontWeight:"700",marginTop:7},
  alertCard:{backgroundColor:"#1C222B",borderRadius:18,borderWidth:1,borderColor:"#4A3525",padding:17,marginBottom:13},
  alertHeader:{flexDirection:"row",justifyContent:"space-between",alignItems:"center"},tag:{backgroundColor:"#2B313A",borderRadius:12,paddingHorizontal:9,paddingVertical:5},tagOn:{backgroundColor:"#3A2A1D"},
  tagText:{color:"#B7C0CA",fontSize:8,fontWeight:"900",letterSpacing:0.8},alertTitle:{color:"#FFF",fontSize:17,fontWeight:"800",marginTop:15},
  description:{color:"#AAB3BE",fontSize:12,lineHeight:18,marginTop:7},button:{backgroundColor:ORANGE,borderRadius:13,paddingVertical:15,alignItems:"center",marginTop:17},
  stopButton:{backgroundColor:"#343B46"},buttonText:{color:"#11151B",fontSize:11,fontWeight:"900",letterSpacing:1.1},
  disclaimer:{color:MUTED,fontSize:9,lineHeight:14,textAlign:"center",marginTop:10},dataCard:{backgroundColor:CARD,borderRadius:18,borderWidth:1,borderColor:BORDER,padding:17},
  dataRow:{flexDirection:"row",justifyContent:"space-between",paddingVertical:11,borderBottomWidth:1,borderBottomColor:"#252D38"},
  dataLabel:{color:MUTED,fontSize:10,letterSpacing:0.8},dataValue:{color:"#E8EDF2",fontSize:11,fontWeight:"700",fontVariant:["tabular-nums"]},
  error:{color:"#FF8A7A",fontSize:11,marginTop:12},footer:{color:"#596473",fontSize:8,textAlign:"center",letterSpacing:1.5,marginTop:22}
});
