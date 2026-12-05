import { registerRootComponent } from 'expo';
// The background location task must be defined before the app registers.
import './src/driver/tracking';
import App from './App';

registerRootComponent(App);
