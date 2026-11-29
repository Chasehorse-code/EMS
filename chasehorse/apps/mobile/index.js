import { registerRootComponent } from 'expo';
// Background location task must be defined before the app registers.
import './src/platform/tracking';
import App from './App';

registerRootComponent(App);
