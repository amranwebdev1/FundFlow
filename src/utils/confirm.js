import { Alert } from 'react-native';

export function confirm(title, message, confirmLabel = 'নিশ্চিত', destructive = false) {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'বাতিল', style: 'cancel', onPress: () => resolve(false) },
        { text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
}
