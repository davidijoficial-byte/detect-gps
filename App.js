import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  Platform,
  Alert
} from "react-native";
import MapView from "react-native-maps";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import * as Notifications from "expo-notifications";

const LOCATION_TASK = "DETECT_GPS_BACKGROUND_LOCATION";
const RADAR_FEED = "https://geiserx.github.io/radares-anunciados-ha/feed.geojson";
const alertedRadarIds = new Set();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false
  })
});

function distanceMeters(a, b) {
  const rad = value => value * Math.PI / 180;
  const dLat = rad(b[0] - a[0]);
  const dLon = rad(b[1] - a[1]);
  const x = Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function radarLabel(feature) {
  const properties = feature.properties || {};
  const labels = {
    fixed: "Radar fijo",
    section: "Radar de tramo",
    trailer: "Radar móvil anunciado",
    mobile_announced: "Control móvil anunciado",
    mobile_stretch: "Tramo con controles móviles",
    mobile_recurring: "Control móvil habitual",
    stretch: "Tramo de control",
    reported: "Control comunicado"
  };
  return labels[properties.kind] || "Punto de control anunciado";
}

// This task is registered at module scope so iOS can launch it in the background.
TaskManager.defineTask(LOCATION_TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;

  const latest = data.locations[data.locations.length - 1];
  const here = [latest.coords.latitude, latest.coords.longitude];

  try {
    const response = await fetch(RADAR_FEED);
    if (!response.ok) return;
    const feed = await response.json();

    for (const feature of feed.features || []) {
      const properties = feature.properties || {};
      if (properties.active === false || feature.geometry?.type !== "Point") continue;
      const allowedKinds = [
        "fixed", "section", "trailer", "mobile_announced",
        "mobile_stretch", "mobile_recurring", "stretch", "reported"
      ];
      if (!allowedKinds.includes(properties.kind)) continue;

      const coords = feature.geometry.coordinates;
      const distance = distanceMeters(here, [coords[1], coords[0]]);
      const id = String(feature.id || properties.name || coords.join(","));

      if (distance <= 700 && !alertedRadarIds.has(id)) {
        alertedRadarIds.add(id);
        const road = properties.road_ref ? " · " + properties.road_ref : "";
        await Notifications.scheduleNotificationAsync({
          content: {
            title: "DETECT GPS · " + radarLabel(feature).toUpperCase(),
            body: "Punto de control a " + Math.max(50, Math.round(distance / 50) * 50) + " metros" + road,
            sound: "default"
          },
          trigger: null
        });
      } else if (distance > 1800) {
        alertedRadarIds.delete(id);
      }
    }
  } catch (taskError) {
    // Background tasks must fail silently and allow the operating system to retry later.
  }
});

export default function App() {
  const mapRef = useRef(null);
  const [speed, setSpeed] = useState(0);
  const [location, setLocation] = useState(null);
  const [permission, setPermission] = useState(false);
  const [backgroundEnabled, setBackgroundEnabled] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [status, setStatus] = useState("CONECTANDO GPS...");

  useEffect(() => {
    let subscription;
    let mounted = true;

    async function startGPS() {
      const result = await Location.requestForegroundPermissionsAsync();
      if (result.status !== "granted") {
        if (mounted) setStatus("PERMITE EL ACCESO A LA UBICACIÓN");
        return;
      }

      if (mounted) {
        setPermission(true);
        setStatus("GPS ACTIVO");
      }

      subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 1000,
          distanceInterval: 1
        },
        position => {
          const coords = position.coords;
          if (!mounted) return;
          setLocation({
            latitude: coords.latitude,
            longitude: coords.longitude
          });
          setSpeed(Math.max(0, Math.round((coords.speed || 0) * 3.6)));
          setStatus("GPS ACTIVO · PRECISIÓN ±" + Math.round(coords.accuracy || 0) + " m");
        }
      );

      const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK);
      if (mounted) setBackgroundEnabled(running);
    }

    startGPS().catch(() => {
      if (mounted) setStatus("NO SE PUDO INICIAR EL GPS");
    });

    return () => {
      mounted = false;
      if (subscription) subscription.remove();
    };
  }, []);

  async function enableBackgroundGPS() {
    try {
      const foreground = await Location.requestForegroundPermissionsAsync();
      if (foreground.status !== "granted") {
        Alert.alert("Permiso necesario", "Permite el acceso a la ubicación para usar DETECT GPS.");
        return;
      }

      const notificationPermission = await Notifications.requestPermissionsAsync();
      if (notificationPermission.status !== "granted") {
        Alert.alert("Avisos desactivados", "Activa las notificaciones para recibir avisos de radares con la pantalla bloqueada.");
      }

      const background = await Location.requestBackgroundPermissionsAsync();
      if (background.status !== "granted") {
        Alert.alert(
          "Falta el permiso Siempre",
          "En Ajustes del iPhone, entra en DETECT GPS > Ubicación y selecciona Siempre. Después vuelve a activar el GPS en segundo plano."
        );
        return;
      }

      const alreadyRunning = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK);
      if (!alreadyRunning) {
        const options = {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 3000,
          distanceInterval: 15,
          pausesUpdatesAutomatically: false,
          showsBackgroundLocationIndicator: true,
          activityType: Location.ActivityType.AutomotiveNavigation
        };

        if (Platform.OS === "android") {
          options.foregroundService = {
            notificationTitle: "DETECT GPS está activo",
            notificationBody: "Vigilando tu ubicación y los puntos de control.",
            notificationColor: "#00d9ff"
          };
        }

        await Location.startLocationUpdatesAsync(LOCATION_TASK, options);
      }

      setBackgroundEnabled(true);
      setControlsVisible(false);
      setStatus("GPS EN SEGUNDO PLANO ACTIVADO");
      Alert.alert("DETECT GPS activado", "La app podrá recibir ubicaciones y emitir avisos de radares mientras esté en segundo plano. iOS puede limitar las actualizaciones y no garantiza avisos si fuerzas el cierre de la app.");
    } catch (error) {
      Alert.alert("No se pudo activar", error.message || "Comprueba los permisos de ubicación.");
    }
  }

  async function stopBackgroundGPS() {
    try {
      const running = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK);
      if (running) await Location.stopLocationUpdatesAsync(LOCATION_TASK);
      setBackgroundEnabled(false);
      setControlsVisible(true);
      setStatus("GPS EN SEGUNDO PLANO DESACTIVADO");
    } catch {
      Alert.alert("Error", "No se pudo detener el GPS en segundo plano.");
    }
  }

  function centerMap() {
    if (location && mapRef.current) {
      mapRef.current.animateToRegion(
        { ...location, latitudeDelta: 0.008, longitudeDelta: 0.008 },
        700
      );
    }
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <MapView
        ref={mapRef}
        style={styles.map}
        initialRegion={{
          latitude: 37.3891,
          longitude: -5.9845,
          latitudeDelta: 0.08,
          longitudeDelta: 0.08
        }}
        showsUserLocation={permission}
        showsMyLocationButton={false}
        onPress={() => setControlsVisible(value => !value)}
        customMapStyle={darkMap}
      />

      {controlsVisible && (
        <>
          <View style={styles.header}>
            <Text style={styles.logo}>DETECT<Text style={styles.accent}> GPS</Text></Text>
            <Text style={styles.subtitle}>SMART DRIVE SYSTEM</Text>
          </View>

          <View style={styles.controlStack}>
            <TouchableOpacity style={styles.centerButton} onPress={centerMap}>
              <Text style={styles.centerText}>◎</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.backgroundButton, backgroundEnabled && styles.backgroundButtonOn]}
              onPress={backgroundEnabled ? stopBackgroundGPS : enableBackgroundGPS}
            >
              <Text style={styles.backgroundButtonText}>
                {backgroundEnabled ? "DETENER GPS EN SEGUNDO PLANO" : "ACTIVAR GPS EN SEGUNDO PLANO"}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.bottom}>
            <Text style={styles.bottomTitle}>DETECT GPS</Text>
            <Text style={styles.bottomText}>Conduce informado. Conduce seguro.</Text>
          </View>
        </>
      )}

      <View style={styles.speedPanel}>
        <Text style={styles.speedLabel}>VELOCIDAD</Text>
        <View style={styles.speedRow}>
          <Text style={styles.speed}>{speed}</Text>
          <Text style={styles.unit}>km/h</Text>
        </View>
      </View>
    </View>
  );
}

const darkMap = [
  { elementType: "geometry", stylers: [{ color: "#0d1720" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#dce8f1" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#0b1118" }, { weight: 3 }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#435361" }] },
  { featureType: "administrative.locality", elementType: "labels.text.fill", stylers: [{ color: "#c5d3df" }] },
  { featureType: "poi", elementType: "geometry", stylers: [{ color: "#172820" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#142820" }] },
  { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: "#a5c4ad" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#344958" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#263846" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#00a9ce" }] },
  { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#08718b" }] },
  { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#71899d" }] },
  { featureType: "road.local", elementType: "geometry", stylers: [{ color: "#2b3d4b" }] },
  { featureType: "transit", elementType: "geometry", stylers: [{ color: "#263846" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#102b3e" }] },
  { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#8dbbd2" }] }
];

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#10151c" },
  map: { ...StyleSheet.absoluteFillObject },
  header: { position: "absolute", top: 55, left: 22 },
  logo: { color: "#ffffff", fontSize: 27, fontWeight: "900", letterSpacing: 2 },
  accent: { color: "#00d9ff" },
  subtitle: { color: "#8c9aaa", fontSize: 9, letterSpacing: 3, marginTop: 3 },
  speedPanel: {
    position: "absolute", left: 12, bottom: 18, minWidth: 104,
    backgroundColor: "rgba(9,15,22,0.88)", borderRadius: 14,
    paddingVertical: 7, paddingHorizontal: 10, alignItems: "flex-start",
    borderWidth: 1, borderColor: "#314454"
  },
  speedLabel: { color: "#9ba9b8", fontSize: 8, letterSpacing: 1 },
  speedRow: { flexDirection: "row", alignItems: "baseline", marginTop: 1 },
  speed: { color: "#ffffff", fontSize: 36, fontWeight: "900" },
  unit: { color: "#00d9ff", fontSize: 11, marginLeft: 4 },
  line: { height: 1, backgroundColor: "#30404e", width: "100%", marginVertical: 10 },
  radar: { color: "#00d9ff", fontSize: 13, fontWeight: "bold", letterSpacing: 1 },
  status: { color: "#a9b5c2", fontSize: 10, marginTop: 7, textAlign: "center" },
  backgroundButton: {
    minHeight: 44, maxWidth: 190, paddingHorizontal: 15,
    borderRadius: 12, backgroundColor: "#062b36", borderWidth: 1,
    borderColor: "#00d9ff", alignItems: "center", justifyContent: "center"
  },
  backgroundButtonOn: { backgroundColor: "#12382c", borderColor: "#3bd18b" },
  backgroundButtonText: { color: "#ffffff", fontSize: 10, fontWeight: "800", letterSpacing: 0.5, textAlign: "center" },
  controlStack: { position: "absolute", right: 18, top: 110, alignItems: "flex-end", gap: 10 },
  centerButton: {
    width: 48, height: 48, borderRadius: 24, backgroundColor: "#111b26",
    borderWidth: 1, borderColor: "#00d9ff", alignItems: "center", justifyContent: "center"
  },
  centerText: { color: "#00d9ff", fontSize: 28 },
  bottom: { position: "absolute", bottom: 25, alignSelf: "center", alignItems: "center" },
  bottomTitle: { color: "#ffffff", fontSize: 12, fontWeight: "bold", letterSpacing: 3 },
  bottomText: { color: "#778594", fontSize: 10, marginTop: 4 }
});
