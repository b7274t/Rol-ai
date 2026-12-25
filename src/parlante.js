import { requireOptionalNativeModule } from 'expo';

/** El parlante propio (modules/parlante). null si no está compilado en la app. */
export default requireOptionalNativeModule('Parlante');
