
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar
} from "react-native";
import MapView from "react-native-maps";
import * as Location from "expo-location";

export default function App() {
  const mapRef = useRef(null);
  const [speed, setSpeed] = useState(0);
  const [location, setLocation] = useState(null);
  const [permission, setPermission] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let subscription;

    async function startGPS() {
      const result =
        await Location.requestForegroundPermissionsAsync();

      if (result.status !== "granted") {
        setError("Permite el acceso al GPS para continuar");
        return;
      }

      setPermission(true);

      subscription = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.BestForNavigation,
          timeInterval: 1000,
          distanceInterval: 1
        },
        (position) => {
          const coords = position.coords;

          setLocation({
            latitude: coords.latitude,
            longitude: coords.longitude
          });

          setSpeed(
            Math.max(0, Math.round((coords.speed || 0) * 3.6))
          );
        }
      );
    }

    startGPS();

    return () => {
      if (subscription) subscription.remove();
    };
  }, []);

  function centerMap() {
    if (location && mapRef.current) {
      mapRef.current.animateToRegion(
        {
          ...location,
          latitudeDelta: 0.008,
          longitudeDelta: 0.008
        },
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
        customMapStyle={darkMap}
      />

      <View style={styles.header}>
        <Text style={styles.logo}>DETECT<Text style={styles.accent}> GPS</Text></Text>
        <Text style={styles.subtitle}>SMART DRIVE SYSTEM</Text>
      </View>

      <View style={styles.speedPanel}>
        <Text style={styles.speedLabel}>VELOCIDAD ACTUAL</Text>
        <View style={styles.speedRow}>
          <Text style={styles.speed}>{speed}</Text>
          <Text style={styles.unit}>km/h</Text>
        </View>
        <View style={styles.line} />
        <Text style={styles.radar}>
          ◉  RADAR DETECTION
        </Text>
        <Text style={styles.status}>
          {error || (permission ? "GPS ACTIVO" : "CONECTANDO GPS...")}
        </Text>
      </View>

      <TouchableOpacity
        style={styles.centerButton}
        onPress={centerMap}
      >
        <Text style={styles.centerText}>◎</Text>
      </TouchableOpacity>

      <View style={styles.bottom}>
        <Text style={styles.bottomTitle}>DETECT GPS</Text>
        <Text style={styles.bottomText}>
          Conduce informado. Conduce seguro.
        </Text>
      </View>
    </View>
  );
}

const darkMap = [
  {
    elementType: "geometry",
    stylers: [{ color: "#171d25" }]
  },
  {
    elementType: "labels.text.fill",
    stylers: [{ color: "#8794a5" }]
  },
  {
    elementType: "labels.text.stroke",
    stylers: [{ color: "#171d25" }]
  },
  {
    featureType: "road",
    elementType: "geometry",
    stylers: [{ color: "#303b49" }]
  },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#101820" }]
  }
];

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#10151c"
  },
  map: {
    ...StyleSheet.absoluteFillObject
  },
  header: {
    position: "absolute",
    top: 55,
    left: 22
  },
  logo: {
    color: "#ffffff",
    fontSize: 27,
    fontWeight: "900",
    letterSpacing: 2
  },
  accent: {
    color: "#00d9ff"
  },
  subtitle: {
    color: "#8c9aaa",
    fontSize: 9,
    letterSpacing: 3,
    marginTop: 3
  },
  speedPanel: {
    position: "absolute",
    bottom: 115,
    left: 18,
    right: 18,
    backgroundColor: "rgba(12,18,26,0.96)",
    borderRadius: 22,
    padding: 22,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#263746"
  },
  speedLabel: {
    color: "#9ba9b8",
    fontSize: 11,
    letterSpacing: 2
  },
  speedRow: {
    flexDirection: "row",
    alignItems: "baseline",
    marginTop: 5
  },
  speed: {
    color: "#ffffff",
    fontSize: 76,
    fontWeight: "900"
  },
  unit: {
    color: "#00d9ff",
    fontSize: 18,
    marginLeft: 8
  },
  line: {
    height: 1,
    backgroundColor: "#30404e",
    width: "100%",
    marginVertical: 12
  },
  radar: {
    color: "#00d9ff",
    fontSize: 13,
    fontWeight: "bold",
    letterSpacing: 1
  },
  status: {
    color: "#a9b5c2",
    fontSize: 10,
    marginTop: 8
  },
  centerButton: {
    position: "absolute",
    right: 25,
    bottom: 390,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#111b26",
    borderWidth: 1,
    borderColor: "#00d9ff",
    alignItems: "center",
    justifyContent: "center"
  },
  centerText: {
    color: "#00d9ff",
    fontSize: 28
  },
  bottom: {
    position: "absolute",
    bottom: 25,
    alignSelf: "center",
    alignItems: "center"
  },
  bottomTitle: {
    color: "#ffffff",
    fontSize: 12,
    fontWeight: "bold",
    letterSpacing: 3
  },
  bottomText: {
    color: "#778594",
    fontSize: 10,
    marginTop: 4
  }
});
