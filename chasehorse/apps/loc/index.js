// The background location task must be defined before the app registers, so Android can wake
// this JS bundle for location updates even when no screen is open.
import './src/tracking';
import { registerRootComponent } from 'expo';
import App from './App';

registerRootComponent(App);
