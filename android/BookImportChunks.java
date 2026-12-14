package __PACKAGE__;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;

/** Bounded native reads for one pending import at a time. */
final class BookImportChunks implements AutoCloseable {
    interface Encoder {
        String encode(byte[] bytes, int count);
    }

    private static final int CHUNK_BYTES = 192 * 1024;
    private byte[] buffer;
    private RandomAccessFile input;
    private File current;
    private long size;
    private long position;
    private boolean closed;

    synchronized String read(File file, long offset, Encoder encoder) throws IOException {
        if (closed || offset < 0) return "";
        try {
            if (!file.equals(current)) {
                release();
                input = new RandomAccessFile(file, "r");
                current = file;
                size = input.length();
            }
            if (offset >= size) {
                release();
                return "";
            }
            if (offset != position) input.seek(offset);
            if (buffer == null) buffer = new byte[CHUNK_BYTES];
            int count = input.read(buffer, 0, (int) Math.min(buffer.length, size - offset));
            if (count < 1) {
                release();
                return "";
            }
            position = offset + count;
            String encoded = encoder.encode(buffer, count);
            if (position >= size) release();
            return encoded;
        } catch (IOException | RuntimeException error) {
            release();
            throw error;
        }
    }

    synchronized void discard(File file) {
        if (file.equals(current)) release();
    }

    @Override public synchronized void close() {
        closed = true;
        release();
        buffer = null;
    }

    private void release() {
        if (input != null) {
            try { input.close(); } catch (IOException ignored) { }
        }
        input = null;
        current = null;
        position = 0;
        size = 0;
    }
}
