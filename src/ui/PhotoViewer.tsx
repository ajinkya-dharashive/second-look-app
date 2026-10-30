import { Image, Modal, Pressable, View } from 'react-native';
import { billPhotoUri } from '../service/billPhotos';
import { Icon } from './icons';
import { makeStyles } from './theme';

/** Full-screen view of a photo kept on this phone. `name` null means closed. */
export function PhotoViewer({ name, onClose }: { name: string | null; onClose: () => void }) {
  const styles = useStyles();
  return (
    <Modal visible={name !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.viewer}>
        {name && <Image source={{ uri: billPhotoUri(name) }} style={styles.img} resizeMode="contain" />}
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close photo" style={styles.close}>
          <Icon name="close" size={22} color="#fff" />
        </Pressable>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles(() => ({
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' },
  img: { width: '100%', height: '85%' },
  close: { position: 'absolute', top: 54, right: 20, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
}));
