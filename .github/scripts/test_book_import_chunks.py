#!/usr/bin/env python3
"""Exercise the APK's actual file reader with a JVM and real files."""
import subprocess
import tempfile
import unittest
from pathlib import Path

from test_native_pcm_clock import java_tool

SOURCE = Path(__file__).resolve().parents[2] / "android" / "BookImportChunks.java"

HARNESS = r"""
package readtest;

import java.io.File;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.Base64;

public final class ChunkHarness {
    private static final int CHUNK = 192 * 1024;
    private static byte[] buffer;

    private static String encode(byte[] bytes, int count) {
        if (buffer != null && bytes != buffer) throw new AssertionError("chunk buffer was replaced");
        buffer = bytes;
        return Base64.getEncoder().encodeToString(Arrays.copyOf(bytes, count));
    }

    private static void verify(BookImportChunks reader, File file, byte[] original, int offset) throws Exception {
        byte[] expected = Arrays.copyOfRange(original, offset, Math.min(original.length, offset + CHUNK));
        byte[] real = Base64.getDecoder().decode(reader.read(file, offset, ChunkHarness::encode));
        if (!Arrays.equals(expected, real)) throw new AssertionError("different bytes at offset " + offset);
    }

    public static void main(String[] args) throws Exception {
        File original = new File(args[0], "first.pdf"), other = new File(args[0], "next.pdf");
        byte[] first = new byte[CHUNK * 2 + 17], second = {4, 17, -8};
        new java.util.Random(129).nextBytes(first);
        Files.write(original.toPath(), first);
        Files.write(other.toPath(), second);
        BookImportChunks reader = new BookImportChunks();
        try {
            verify(reader, original, first, 0);
            verify(reader, original, first, CHUNK);
            verify(reader, original, first, CHUNK * 2);
            verify(reader, original, first, first.length);
            verify(reader, original, first, 17);
            verify(reader, other, second, 0);
            verify(reader, original, first, 0);
            reader.discard(original);
            verify(reader, original, first, CHUNK);
        } finally {
            reader.close();
        }
        verify(reader, original, first, first.length);
        if (!reader.read(other, 0, ChunkHarness::encode).isEmpty()) throw new AssertionError("closed reader read another file");
    }
}
"""


class BookImportChunksTest(unittest.TestCase):
    def test_reads_exact_bytes_when_switching_sources_or_retrying_offsets(self):
        with tempfile.TemporaryDirectory() as work:
            directory = Path(work)
            (directory / "BookImportChunks.java").write_text(
                SOURCE.read_text(encoding="utf-8").replace("__PACKAGE__", "readtest"), encoding="utf-8"
            )
            (directory / "ChunkHarness.java").write_text(HARNESS, encoding="utf-8")
            subprocess.run([java_tool("javac"), "-d", work, "BookImportChunks.java", "ChunkHarness.java"],
                           cwd=work, check=True)
            subprocess.run([java_tool("java"), "-cp", work, "readtest.ChunkHarness", work], check=True)


if __name__ == "__main__":
    unittest.main()
