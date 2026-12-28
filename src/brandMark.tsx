import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from './theme';

/** Tafarina brand mark: a wall crossed by a check mark, standing on a mirrored-L base. The check is a hole. */
export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <View accessible={false} style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Path d="M36.5 1.39L3 10L3 39.25L36.5 30.64ZM14.7 23.89L9.84 19.74L6.21 24L16.09 32.44L34.51 1.9L26.77 3.89Z" fill={colors.text} fillRule="evenodd" />
        <Path d="M45 7L39.5 2.29L39.5 33.36L4.57 42.35L10 47L45 38Z" fill={colors.brandTeal} />
      </Svg>
    </View>
  );
}
