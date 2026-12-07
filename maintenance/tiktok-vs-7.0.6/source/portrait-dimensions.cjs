var __getOwnPropNames = Object.getOwnPropertyNames;
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/utils.js
var require_utils = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/utils.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.readUInt64 = exports2.readUInt32LE = exports2.readUInt32BE = exports2.readInt32LE = exports2.readUInt24LE = exports2.readUInt16LE = exports2.readUInt16BE = exports2.readInt16LE = exports2.toHexString = exports2.toUTF8String = void 0;
    exports2.readUInt = readUInt;
    exports2.findBox = findBox;
    var decoder = new TextDecoder();
    var toUTF8String = (input, start = 0, end = input.length) => decoder.decode(input.slice(start, end));
    exports2.toUTF8String = toUTF8String;
    var toHexString = (input, start = 0, end = input.length) => input.slice(start, end).reduce((memo, i) => memo + `0${i.toString(16)}`.slice(-2), "");
    exports2.toHexString = toHexString;
    var getView = (input, offset) => new DataView(input.buffer, input.byteOffset + offset);
    var readInt16LE = (input, offset = 0) => getView(input, offset).getInt16(0, true);
    exports2.readInt16LE = readInt16LE;
    var readUInt16BE = (input, offset = 0) => getView(input, offset).getUint16(0, false);
    exports2.readUInt16BE = readUInt16BE;
    var readUInt16LE = (input, offset = 0) => getView(input, offset).getUint16(0, true);
    exports2.readUInt16LE = readUInt16LE;
    var readUInt24LE = (input, offset = 0) => {
      const view = getView(input, offset);
      return view.getUint16(0, true) + (view.getUint8(2) << 16);
    };
    exports2.readUInt24LE = readUInt24LE;
    var readInt32LE = (input, offset = 0) => getView(input, offset).getInt32(0, true);
    exports2.readInt32LE = readInt32LE;
    var readUInt32BE = (input, offset = 0) => getView(input, offset).getUint32(0, false);
    exports2.readUInt32BE = readUInt32BE;
    var readUInt32LE = (input, offset = 0) => getView(input, offset).getUint32(0, true);
    exports2.readUInt32LE = readUInt32LE;
    var readUInt64 = (input, offset, isBigEndian) => getView(input, offset).getBigUint64(0, !isBigEndian);
    exports2.readUInt64 = readUInt64;
    var methods = {
      readUInt16BE: exports2.readUInt16BE,
      readUInt16LE: exports2.readUInt16LE,
      readUInt32BE: exports2.readUInt32BE,
      readUInt32LE: exports2.readUInt32LE
    };
    function readUInt(input, bits, offset = 0, isBigEndian = false) {
      const endian = isBigEndian ? "BE" : "LE";
      const methodName = `readUInt${bits}${endian}`;
      return methods[methodName](input, offset);
    }
    var BOX_HEADER_SIZE = 8;
    function readBox(input, offset) {
      if (input.length - offset < BOX_HEADER_SIZE)
        return void 0;
      const boxSize = (0, exports2.readUInt32BE)(input, offset);
      if (input.length - offset < boxSize)
        return void 0;
      return {
        name: (0, exports2.toUTF8String)(input, 4 + offset, 8 + offset),
        offset,
        size: boxSize
      };
    }
    function findBox(input, boxName, startOffset) {
      let currentOffset = startOffset;
      while (currentOffset < input.length) {
        if (input.length - currentOffset < 4)
          break;
        const boxSize = (0, exports2.readUInt32BE)(input, currentOffset);
        if (boxSize < BOX_HEADER_SIZE) {
          currentOffset += BOX_HEADER_SIZE;
          continue;
        }
        const box = readBox(input, currentOffset);
        if (!box)
          break;
        if (box.name === boxName)
          return box;
        currentOffset += box.size;
      }
      return void 0;
    }
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/bmp.js
var require_bmp = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/bmp.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.BMP = void 0;
    var utils_1 = require_utils();
    exports2.BMP = {
      validate: (input) => (0, utils_1.toUTF8String)(input, 0, 2) === "BM",
      calculate: (input) => ({
        height: Math.abs((0, utils_1.readInt32LE)(input, 22)),
        width: (0, utils_1.readUInt32LE)(input, 18)
      })
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/ico.js
var require_ico = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/ico.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.ICO = void 0;
    var utils_1 = require_utils();
    var TYPE_ICON = 1;
    var SIZE_HEADER = 2 + 2 + 2;
    var SIZE_IMAGE_ENTRY = 1 + 1 + 1 + 1 + 2 + 2 + 4 + 4;
    function getSizeFromOffset(input, offset) {
      const value = input[offset];
      return value === 0 ? 256 : value;
    }
    function getImageSize(input, imageIndex) {
      const offset = SIZE_HEADER + imageIndex * SIZE_IMAGE_ENTRY;
      return {
        height: getSizeFromOffset(input, offset + 1),
        width: getSizeFromOffset(input, offset)
      };
    }
    exports2.ICO = {
      validate(input) {
        const reserved = (0, utils_1.readUInt16LE)(input, 0);
        const imageCount = (0, utils_1.readUInt16LE)(input, 4);
        if (reserved !== 0 || imageCount === 0)
          return false;
        const imageType = (0, utils_1.readUInt16LE)(input, 2);
        return imageType === TYPE_ICON;
      },
      calculate(input) {
        const nbImages = (0, utils_1.readUInt16LE)(input, 4);
        if (SIZE_HEADER + nbImages * SIZE_IMAGE_ENTRY > input.length) {
          throw new TypeError("Invalid ICO");
        }
        const imageSize = getImageSize(input, 0);
        if (nbImages === 1)
          return imageSize;
        const images = [];
        for (let imageIndex = 0; imageIndex < nbImages; imageIndex += 1) {
          images.push(getImageSize(input, imageIndex));
        }
        return {
          width: imageSize.width,
          height: imageSize.height,
          images
        };
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/cur.js
var require_cur = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/cur.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.CUR = void 0;
    var ico_1 = require_ico();
    var utils_1 = require_utils();
    var TYPE_CURSOR = 2;
    exports2.CUR = {
      validate(input) {
        const reserved = (0, utils_1.readUInt16LE)(input, 0);
        const imageCount = (0, utils_1.readUInt16LE)(input, 4);
        if (reserved !== 0 || imageCount === 0)
          return false;
        const imageType = (0, utils_1.readUInt16LE)(input, 2);
        return imageType === TYPE_CURSOR;
      },
      calculate: (input) => ico_1.ICO.calculate(input)
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/dds.js
var require_dds = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/dds.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.DDS = void 0;
    var utils_1 = require_utils();
    exports2.DDS = {
      validate: (input) => (0, utils_1.readUInt32LE)(input, 0) === 542327876,
      calculate: (input) => ({
        height: (0, utils_1.readUInt32LE)(input, 12),
        width: (0, utils_1.readUInt32LE)(input, 16)
      })
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/gif.js
var require_gif = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/gif.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.GIF = void 0;
    var utils_1 = require_utils();
    var gifRegexp = /^GIF8[79]a/;
    exports2.GIF = {
      validate: (input) => gifRegexp.test((0, utils_1.toUTF8String)(input, 0, 6)),
      calculate: (input) => ({
        height: (0, utils_1.readUInt16LE)(input, 8),
        width: (0, utils_1.readUInt16LE)(input, 6)
      })
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/heif.js
var require_heif = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/heif.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.HEIF = void 0;
    var utils_1 = require_utils();
    var brandMap = {
      avif: "avif",
      mif1: "heif",
      msf1: "heif",
      heic: "heic",
      heix: "heic",
      hevc: "heic",
      hevx: "heic"
    };
    exports2.HEIF = {
      validate(input) {
        const boxType = (0, utils_1.toUTF8String)(input, 4, 8);
        if (boxType !== "ftyp")
          return false;
        const ftypBox = (0, utils_1.findBox)(input, "ftyp", 0);
        if (!ftypBox)
          return false;
        const brand = (0, utils_1.toUTF8String)(input, ftypBox.offset + 8, ftypBox.offset + 12);
        return brand in brandMap;
      },
      calculate(input) {
        const metaBox = (0, utils_1.findBox)(input, "meta", 0);
        const iprpBox = metaBox && (0, utils_1.findBox)(input, "iprp", metaBox.offset + 12);
        const ipcoBox = iprpBox && (0, utils_1.findBox)(input, "ipco", iprpBox.offset + 8);
        if (!ipcoBox) {
          throw new TypeError("Invalid HEIF, no ipco box found");
        }
        const type = (0, utils_1.toUTF8String)(input, 8, 12);
        const images = [];
        let currentOffset = ipcoBox.offset + 8;
        while (currentOffset < ipcoBox.offset + ipcoBox.size) {
          const ispeBox = (0, utils_1.findBox)(input, "ispe", currentOffset);
          if (!ispeBox)
            break;
          if (ispeBox.size < 20) {
            throw new TypeError("Invalid HEIF");
          }
          const rawWidth = (0, utils_1.readUInt32BE)(input, ispeBox.offset + 12);
          const rawHeight = (0, utils_1.readUInt32BE)(input, ispeBox.offset + 16);
          const clapBox = (0, utils_1.findBox)(input, "clap", currentOffset);
          let width = rawWidth;
          const height = rawHeight;
          if (clapBox && clapBox.size >= 16 && clapBox.offset < ipcoBox.offset + ipcoBox.size) {
            const cropRight = (0, utils_1.readUInt32BE)(input, clapBox.offset + 12);
            width = rawWidth - cropRight;
          }
          images.push({ height, width });
          const nextOffset = ispeBox.offset + ispeBox.size;
          if (nextOffset <= currentOffset) {
            throw new TypeError("Invalid HEIF");
          }
          currentOffset = nextOffset;
        }
        if (images.length === 0) {
          throw new TypeError("Invalid HEIF, no sizes found");
        }
        return {
          width: images[0].width,
          height: images[0].height,
          type,
          ...images.length > 1 ? { images } : {}
        };
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/icns.js
var require_icns = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/icns.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.ICNS = void 0;
    var utils_1 = require_utils();
    var SIZE_HEADER = 4 + 4;
    var FILE_LENGTH_OFFSET = 4;
    var ENTRY_LENGTH_OFFSET = 4;
    var ICON_TYPE_SIZE = {
      ICON: 32,
      "ICN#": 32,
      "icm#": 16,
      icm4: 16,
      icm8: 16,
      "ics#": 16,
      ics4: 16,
      ics8: 16,
      is32: 16,
      s8mk: 16,
      icp4: 16,
      icl4: 32,
      icl8: 32,
      il32: 32,
      l8mk: 32,
      icp5: 32,
      ic11: 32,
      ich4: 48,
      ich8: 48,
      ih32: 48,
      h8mk: 48,
      icp6: 64,
      ic12: 32,
      it32: 128,
      t8mk: 128,
      ic07: 128,
      ic08: 256,
      ic13: 256,
      ic09: 512,
      ic14: 512,
      ic10: 1024
    };
    function readImageHeader(input, imageOffset) {
      const imageLengthOffset = imageOffset + ENTRY_LENGTH_OFFSET;
      if (imageLengthOffset + 4 > input.length) {
        throw new TypeError("Invalid ICNS");
      }
      return [
        (0, utils_1.toUTF8String)(input, imageOffset, imageLengthOffset),
        (0, utils_1.readUInt32BE)(input, imageLengthOffset)
      ];
    }
    function getImageSize(type) {
      const size = ICON_TYPE_SIZE[type];
      return { width: size, height: size, type };
    }
    exports2.ICNS = {
      validate: (input) => (0, utils_1.toUTF8String)(input, 0, 4) === "icns",
      calculate(input) {
        const inputLength = input.length;
        const fileLength = (0, utils_1.readUInt32BE)(input, FILE_LENGTH_OFFSET);
        let imageOffset = SIZE_HEADER;
        const images = [];
        while (imageOffset < fileLength && imageOffset < inputLength) {
          const imageHeader = readImageHeader(input, imageOffset);
          const entryLength = imageHeader[1];
          if (entryLength < 8) {
            throw new TypeError("Invalid ICNS");
          }
          const imageSize = getImageSize(imageHeader[0]);
          images.push(imageSize);
          imageOffset += entryLength;
        }
        if (images.length === 0) {
          throw new TypeError("Invalid ICNS, no sizes found");
        }
        return {
          width: images[0].width,
          height: images[0].height,
          ...images.length > 1 ? { images } : {}
        };
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/j2c.js
var require_j2c = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/j2c.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.J2C = void 0;
    var utils_1 = require_utils();
    exports2.J2C = {
      validate: (input) => (0, utils_1.readUInt32BE)(input, 0) === 4283432785,
      calculate: (input) => ({
        height: (0, utils_1.readUInt32BE)(input, 12),
        width: (0, utils_1.readUInt32BE)(input, 8)
      })
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/jp2.js
var require_jp2 = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/jp2.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.JP2 = void 0;
    var utils_1 = require_utils();
    exports2.JP2 = {
      validate(input) {
        const boxType = (0, utils_1.toUTF8String)(input, 4, 8);
        if (boxType !== "jP  ")
          return false;
        const ftypBox = (0, utils_1.findBox)(input, "ftyp", 0);
        if (!ftypBox)
          return false;
        const brand = (0, utils_1.toUTF8String)(input, ftypBox.offset + 8, ftypBox.offset + 12);
        return brand === "jp2 ";
      },
      calculate(input) {
        const jp2hBox = (0, utils_1.findBox)(input, "jp2h", 0);
        const ihdrBox = jp2hBox && (0, utils_1.findBox)(input, "ihdr", jp2hBox.offset + 8);
        if (ihdrBox) {
          return {
            height: (0, utils_1.readUInt32BE)(input, ihdrBox.offset + 8),
            width: (0, utils_1.readUInt32BE)(input, ihdrBox.offset + 12)
          };
        }
        throw new TypeError("Unsupported JPEG 2000 format");
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/jpg.js
var require_jpg = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/jpg.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.JPG = void 0;
    var utils_1 = require_utils();
    var EXIF_MARKER = "45786966";
    var APP1_DATA_SIZE_BYTES = 2;
    var EXIF_HEADER_BYTES = 6;
    var TIFF_BYTE_ALIGN_BYTES = 2;
    var BIG_ENDIAN_BYTE_ALIGN = "4d4d";
    var LITTLE_ENDIAN_BYTE_ALIGN = "4949";
    var IDF_ENTRY_BYTES = 12;
    var NUM_DIRECTORY_ENTRIES_BYTES = 2;
    function isEXIF(input) {
      return (0, utils_1.toHexString)(input, 2, 6) === EXIF_MARKER;
    }
    function extractSize(input, index) {
      return {
        height: (0, utils_1.readUInt16BE)(input, index),
        width: (0, utils_1.readUInt16BE)(input, index + 2)
      };
    }
    function extractOrientation(exifBlock, isBigEndian) {
      const idfOffset = 8;
      const offset = EXIF_HEADER_BYTES + idfOffset;
      const idfDirectoryEntries = (0, utils_1.readUInt)(exifBlock, 16, offset, isBigEndian);
      for (let directoryEntryNumber = 0; directoryEntryNumber < idfDirectoryEntries; directoryEntryNumber++) {
        const start = offset + NUM_DIRECTORY_ENTRIES_BYTES + directoryEntryNumber * IDF_ENTRY_BYTES;
        const end = start + IDF_ENTRY_BYTES;
        if (start > exifBlock.length) {
          return;
        }
        const block = exifBlock.slice(start, end);
        const tagNumber = (0, utils_1.readUInt)(block, 16, 0, isBigEndian);
        if (tagNumber === 274) {
          const dataFormat = (0, utils_1.readUInt)(block, 16, 2, isBigEndian);
          if (dataFormat !== 3) {
            return;
          }
          const numberOfComponents = (0, utils_1.readUInt)(block, 32, 4, isBigEndian);
          if (numberOfComponents !== 1) {
            return;
          }
          return (0, utils_1.readUInt)(block, 16, 8, isBigEndian);
        }
      }
    }
    function validateExifBlock(input, index) {
      const exifBlock = input.slice(APP1_DATA_SIZE_BYTES, index);
      const byteAlign = (0, utils_1.toHexString)(exifBlock, EXIF_HEADER_BYTES, EXIF_HEADER_BYTES + TIFF_BYTE_ALIGN_BYTES);
      const isBigEndian = byteAlign === BIG_ENDIAN_BYTE_ALIGN;
      const isLittleEndian = byteAlign === LITTLE_ENDIAN_BYTE_ALIGN;
      if (isBigEndian || isLittleEndian) {
        return extractOrientation(exifBlock, isBigEndian);
      }
    }
    function validateInput(input, index) {
      if (index > input.length) {
        throw new TypeError("Corrupt JPG, exceeded buffer limits");
      }
    }
    exports2.JPG = {
      validate: (input) => (0, utils_1.toHexString)(input, 0, 2) === "ffd8",
      calculate(_input) {
        let input = _input.slice(4);
        let orientation;
        let next;
        while (input.length) {
          const i = (0, utils_1.readUInt16BE)(input, 0);
          validateInput(input, i);
          if (input[i] !== 255) {
            input = input.slice(1);
            continue;
          }
          if (isEXIF(input)) {
            orientation = validateExifBlock(input, i);
          }
          next = input[i + 1];
          if (next === 192 || next === 193 || next === 194) {
            const size = extractSize(input, i + 5);
            if (!orientation) {
              return size;
            }
            return {
              height: size.height,
              orientation,
              width: size.width
            };
          }
          input = input.slice(i + 2);
        }
        throw new TypeError("Invalid JPG, no size found");
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/utils/bit-reader.js
var require_bit_reader = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/utils/bit-reader.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.BitReader = void 0;
    var BitReader = class {
      input;
      endianness;
      byteOffset = 2;
      bitOffset = 0;
      constructor(input, endianness) {
        this.input = input;
        this.endianness = endianness;
      }
      getBits(length = 1) {
        let result = 0;
        let bitsRead = 0;
        while (bitsRead < length) {
          if (this.byteOffset >= this.input.length) {
            throw new Error("Reached end of input");
          }
          const currentByte = this.input[this.byteOffset];
          const bitsLeft = 8 - this.bitOffset;
          const bitsToRead = Math.min(length - bitsRead, bitsLeft);
          if (this.endianness === "little-endian") {
            const mask = (1 << bitsToRead) - 1;
            const bits = currentByte >> this.bitOffset & mask;
            result |= bits << bitsRead;
          } else {
            const mask = (1 << bitsToRead) - 1 << 8 - this.bitOffset - bitsToRead;
            const bits = (currentByte & mask) >> 8 - this.bitOffset - bitsToRead;
            result = result << bitsToRead | bits;
          }
          bitsRead += bitsToRead;
          this.bitOffset += bitsToRead;
          if (this.bitOffset === 8) {
            this.byteOffset++;
            this.bitOffset = 0;
          }
        }
        return result;
      }
    };
    exports2.BitReader = BitReader;
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/jxl-stream.js
var require_jxl_stream = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/jxl-stream.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.JXLStream = void 0;
    var bit_reader_1 = require_bit_reader();
    var utils_1 = require_utils();
    function calculateImageDimension(reader, isSmallImage) {
      if (isSmallImage) {
        return 8 * (1 + reader.getBits(5));
      }
      const sizeClass = reader.getBits(2);
      const extraBits = [9, 13, 18, 30][sizeClass];
      return 1 + reader.getBits(extraBits);
    }
    function calculateImageWidth(reader, isSmallImage, widthMode, height) {
      if (isSmallImage && widthMode === 0) {
        return 8 * (1 + reader.getBits(5));
      }
      if (widthMode === 0) {
        return calculateImageDimension(reader, false);
      }
      const aspectRatios = [1, 1.2, 4 / 3, 1.5, 16 / 9, 5 / 4, 2];
      return Math.floor(height * aspectRatios[widthMode - 1]);
    }
    exports2.JXLStream = {
      validate: (input) => {
        return (0, utils_1.toHexString)(input, 0, 2) === "ff0a";
      },
      calculate(input) {
        const reader = new bit_reader_1.BitReader(input, "little-endian");
        const isSmallImage = reader.getBits(1) === 1;
        const height = calculateImageDimension(reader, isSmallImage);
        const widthMode = reader.getBits(3);
        const width = calculateImageWidth(reader, isSmallImage, widthMode, height);
        return { width, height };
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/jxl.js
var require_jxl = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/jxl.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.JXL = void 0;
    var jxl_stream_1 = require_jxl_stream();
    var utils_1 = require_utils();
    function extractCodestream(input) {
      const jxlcBox = (0, utils_1.findBox)(input, "jxlc", 0);
      if (jxlcBox) {
        return input.slice(jxlcBox.offset + 8, jxlcBox.offset + jxlcBox.size);
      }
      const partialStreams = extractPartialStreams(input);
      if (partialStreams.length > 0) {
        return concatenateCodestreams(partialStreams);
      }
      return void 0;
    }
    function extractPartialStreams(input) {
      const partialStreams = [];
      let offset = 0;
      while (offset < input.length) {
        const jxlpBox = (0, utils_1.findBox)(input, "jxlp", offset);
        if (!jxlpBox)
          break;
        if (jxlpBox.size < 12) {
          throw new TypeError("Invalid JXL");
        }
        partialStreams.push(input.slice(jxlpBox.offset + 12, jxlpBox.offset + jxlpBox.size));
        offset = jxlpBox.offset + jxlpBox.size;
      }
      return partialStreams;
    }
    function concatenateCodestreams(partialCodestreams) {
      const totalLength = partialCodestreams.reduce((acc, curr) => acc + curr.length, 0);
      const codestream = new Uint8Array(totalLength);
      let position = 0;
      for (const partial of partialCodestreams) {
        codestream.set(partial, position);
        position += partial.length;
      }
      return codestream;
    }
    exports2.JXL = {
      validate: (input) => {
        const boxType = (0, utils_1.toUTF8String)(input, 4, 8);
        if (boxType !== "JXL ")
          return false;
        const ftypBox = (0, utils_1.findBox)(input, "ftyp", 0);
        if (!ftypBox)
          return false;
        const brand = (0, utils_1.toUTF8String)(input, ftypBox.offset + 8, ftypBox.offset + 12);
        return brand === "jxl ";
      },
      calculate(input) {
        const codestream = extractCodestream(input);
        if (codestream)
          return jxl_stream_1.JXLStream.calculate(codestream);
        throw new TypeError("Invalid JXL");
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/ktx.js
var require_ktx = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/ktx.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.KTX = void 0;
    var utils_1 = require_utils();
    exports2.KTX = {
      validate: (input) => {
        const signature = (0, utils_1.toUTF8String)(input, 1, 7);
        return ["KTX 11", "KTX 20"].includes(signature);
      },
      calculate: (input) => {
        const type = input[5] === 49 ? "ktx" : "ktx2";
        const offset = type === "ktx" ? 36 : 20;
        return {
          height: (0, utils_1.readUInt32LE)(input, offset + 4),
          width: (0, utils_1.readUInt32LE)(input, offset),
          type
        };
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/png.js
var require_png = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/png.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.PNG = void 0;
    var utils_1 = require_utils();
    var pngSignature = "PNG\r\n\n";
    var pngImageHeaderChunkName = "IHDR";
    var pngFriedChunkName = "CgBI";
    exports2.PNG = {
      validate(input) {
        if (pngSignature === (0, utils_1.toUTF8String)(input, 1, 8)) {
          let chunkName = (0, utils_1.toUTF8String)(input, 12, 16);
          if (chunkName === pngFriedChunkName) {
            chunkName = (0, utils_1.toUTF8String)(input, 28, 32);
          }
          if (chunkName !== pngImageHeaderChunkName) {
            throw new TypeError("Invalid PNG");
          }
          return true;
        }
        return false;
      },
      calculate(input) {
        if ((0, utils_1.toUTF8String)(input, 12, 16) === pngFriedChunkName) {
          return {
            height: (0, utils_1.readUInt32BE)(input, 36),
            width: (0, utils_1.readUInt32BE)(input, 32)
          };
        }
        return {
          height: (0, utils_1.readUInt32BE)(input, 20),
          width: (0, utils_1.readUInt32BE)(input, 16)
        };
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/pnm.js
var require_pnm = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/pnm.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.PNM = void 0;
    var utils_1 = require_utils();
    var PNMTypes = {
      P1: "pbm/ascii",
      P2: "pgm/ascii",
      P3: "ppm/ascii",
      P4: "pbm",
      P5: "pgm",
      P6: "ppm",
      P7: "pam",
      PF: "pfm"
    };
    var handlers = {
      default: (lines) => {
        let dimensions = [];
        while (lines.length > 0) {
          const line = lines.shift();
          if (line[0] === "#") {
            continue;
          }
          dimensions = line.split(" ");
          break;
        }
        if (dimensions.length === 2) {
          return {
            height: Number.parseInt(dimensions[1], 10),
            width: Number.parseInt(dimensions[0], 10)
          };
        }
        throw new TypeError("Invalid PNM");
      },
      pam: (lines) => {
        const size = {};
        while (lines.length > 0) {
          const line = lines.shift();
          if (line.length > 16 || line.charCodeAt(0) > 128) {
            continue;
          }
          const [key, value] = line.split(" ");
          if (key && value) {
            size[key.toLowerCase()] = Number.parseInt(value, 10);
          }
          if (size.height && size.width) {
            break;
          }
        }
        if (size.height && size.width) {
          return {
            height: size.height,
            width: size.width
          };
        }
        throw new TypeError("Invalid PAM");
      }
    };
    exports2.PNM = {
      validate: (input) => (0, utils_1.toUTF8String)(input, 0, 2) in PNMTypes,
      calculate(input) {
        const signature = (0, utils_1.toUTF8String)(input, 0, 2);
        const type = PNMTypes[signature];
        const lines = (0, utils_1.toUTF8String)(input, 3).split(/[\r\n]+/);
        const handler = handlers[type] || handlers.default;
        return handler(lines);
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/psd.js
var require_psd = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/psd.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.PSD = void 0;
    var utils_1 = require_utils();
    exports2.PSD = {
      validate: (input) => (0, utils_1.toUTF8String)(input, 0, 4) === "8BPS",
      calculate: (input) => ({
        height: (0, utils_1.readUInt32BE)(input, 14),
        width: (0, utils_1.readUInt32BE)(input, 18)
      })
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/svg.js
var require_svg = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/svg.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.SVG = void 0;
    var utils_1 = require_utils();
    var svgReg = /<svg\s([^>"']|"[^"]*"|'[^']*')*>/;
    var extractorRegExps = {
      height: /\sheight=(['"])([^%]+?)\1/,
      root: svgReg,
      viewbox: /\sviewBox=(['"])(.+?)\1/i,
      width: /\swidth=(['"])([^%]+?)\1/
    };
    var INCH_CM = 2.54;
    var units = {
      in: 96,
      cm: 96 / INCH_CM,
      em: 16,
      ex: 8,
      m: 96 / INCH_CM * 100,
      mm: 96 / INCH_CM / 10,
      pc: 96 / 72 / 12,
      pt: 96 / 72,
      px: 1
    };
    var unitsReg = new RegExp(`^([0-9.]+(?:e\\d+)?)(${Object.keys(units).join("|")})?$`);
    function parseLength(len) {
      const m = unitsReg.exec(len);
      if (!m) {
        return void 0;
      }
      return Math.round(Number(m[1]) * (units[m[2]] || 1));
    }
    function parseViewbox(viewbox) {
      const bounds = viewbox.split(" ");
      return {
        height: parseLength(bounds[3]),
        width: parseLength(bounds[2])
      };
    }
    function parseAttributes(root) {
      const width = root.match(extractorRegExps.width);
      const height = root.match(extractorRegExps.height);
      const viewbox = root.match(extractorRegExps.viewbox);
      return {
        height: height && parseLength(height[2]),
        viewbox: viewbox && parseViewbox(viewbox[2]),
        width: width && parseLength(width[2])
      };
    }
    function calculateByDimensions(attrs) {
      return {
        height: attrs.height,
        width: attrs.width
      };
    }
    function calculateByViewbox(attrs, viewbox) {
      const ratio = viewbox.width / viewbox.height;
      if (attrs.width) {
        return {
          height: Math.floor(attrs.width / ratio),
          width: attrs.width
        };
      }
      if (attrs.height) {
        return {
          height: attrs.height,
          width: Math.floor(attrs.height * ratio)
        };
      }
      return {
        height: viewbox.height,
        width: viewbox.width
      };
    }
    exports2.SVG = {
      validate: (input) => svgReg.test((0, utils_1.toUTF8String)(input, 0, 1e3)),
      calculate(input) {
        const root = (0, utils_1.toUTF8String)(input).match(extractorRegExps.root);
        if (root) {
          const attrs = parseAttributes(root[0]);
          if (attrs.width && attrs.height) {
            return calculateByDimensions(attrs);
          }
          if (attrs.viewbox) {
            return calculateByViewbox(attrs, attrs.viewbox);
          }
        }
        throw new TypeError("Invalid SVG");
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/tga.js
var require_tga = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/tga.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.TGA = void 0;
    var utils_1 = require_utils();
    exports2.TGA = {
      validate(input) {
        return (0, utils_1.readUInt16LE)(input, 0) === 0 && (0, utils_1.readUInt16LE)(input, 4) === 0;
      },
      calculate(input) {
        return {
          height: (0, utils_1.readUInt16LE)(input, 14),
          width: (0, utils_1.readUInt16LE)(input, 12)
        };
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/tiff.js
var require_tiff = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/tiff.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.TIFF = void 0;
    var utils_1 = require_utils();
    var CONSTANTS = {
      TAG: {
        WIDTH: 256,
        HEIGHT: 257,
        COMPRESSION: 259
      },
      TYPE: {
        SHORT: 3,
        LONG: 4,
        LONG8: 16
      },
      ENTRY_SIZE: {
        STANDARD: 12,
        BIG: 20
      },
      COUNT_SIZE: {
        STANDARD: 2,
        BIG: 8
      }
    };
    function readIFD(input, { isBigEndian, isBigTiff }) {
      const ifdOffset = isBigTiff ? Number((0, utils_1.readUInt64)(input, 8, isBigEndian)) : (0, utils_1.readUInt)(input, 32, 4, isBigEndian);
      const entryCountSize = isBigTiff ? CONSTANTS.COUNT_SIZE.BIG : CONSTANTS.COUNT_SIZE.STANDARD;
      return input.slice(ifdOffset + entryCountSize);
    }
    function readTagValue(input, type, offset, isBigEndian) {
      switch (type) {
        case CONSTANTS.TYPE.SHORT:
          return (0, utils_1.readUInt)(input, 16, offset, isBigEndian);
        case CONSTANTS.TYPE.LONG:
          return (0, utils_1.readUInt)(input, 32, offset, isBigEndian);
        case CONSTANTS.TYPE.LONG8: {
          const value = Number((0, utils_1.readUInt64)(input, offset, isBigEndian));
          if (value > Number.MAX_SAFE_INTEGER) {
            throw new TypeError("Value too large");
          }
          return value;
        }
        default:
          return 0;
      }
    }
    function nextTag(input, isBigTiff) {
      const entrySize = isBigTiff ? CONSTANTS.ENTRY_SIZE.BIG : CONSTANTS.ENTRY_SIZE.STANDARD;
      if (input.length > entrySize) {
        return input.slice(entrySize);
      }
    }
    function extractTags(input, { isBigEndian, isBigTiff }) {
      const tags = {};
      let temp = input;
      while (temp?.length) {
        const code = (0, utils_1.readUInt)(temp, 16, 0, isBigEndian);
        const type = (0, utils_1.readUInt)(temp, 16, 2, isBigEndian);
        const length = isBigTiff ? Number((0, utils_1.readUInt64)(temp, 4, isBigEndian)) : (0, utils_1.readUInt)(temp, 32, 4, isBigEndian);
        if (code === 0)
          break;
        if (length === 1 && (type === CONSTANTS.TYPE.SHORT || type === CONSTANTS.TYPE.LONG || isBigTiff && type === CONSTANTS.TYPE.LONG8)) {
          const valueOffset = isBigTiff ? 12 : 8;
          tags[code] = readTagValue(temp, type, valueOffset, isBigEndian);
        }
        temp = nextTag(temp, isBigTiff);
      }
      return tags;
    }
    function determineFormat(input) {
      const signature = (0, utils_1.toUTF8String)(input, 0, 2);
      const version = (0, utils_1.readUInt)(input, 16, 2, signature === "MM");
      return {
        isBigEndian: signature === "MM",
        isBigTiff: version === 43
      };
    }
    function validateBigTIFFHeader(input, isBigEndian) {
      const byteSize = (0, utils_1.readUInt)(input, 16, 4, isBigEndian);
      const reserved = (0, utils_1.readUInt)(input, 16, 6, isBigEndian);
      if (byteSize !== 8 || reserved !== 0) {
        throw new TypeError("Invalid BigTIFF header");
      }
    }
    var signatures = /* @__PURE__ */ new Set([
      "49492a00",
      "4d4d002a",
      "49492b00",
      "4d4d002b"
    ]);
    exports2.TIFF = {
      validate: (input) => {
        const signature = (0, utils_1.toHexString)(input, 0, 4);
        return signatures.has(signature);
      },
      calculate(input) {
        const format = determineFormat(input);
        if (format.isBigTiff) {
          validateBigTIFFHeader(input, format.isBigEndian);
        }
        const ifdBuffer = readIFD(input, format);
        const tags = extractTags(ifdBuffer, format);
        const info = {
          height: tags[CONSTANTS.TAG.HEIGHT],
          width: tags[CONSTANTS.TAG.WIDTH],
          type: format.isBigTiff ? "bigtiff" : "tiff"
        };
        if (tags[CONSTANTS.TAG.COMPRESSION]) {
          info.compression = tags[CONSTANTS.TAG.COMPRESSION];
        }
        if (!info.width || !info.height) {
          throw new TypeError("Invalid Tiff. Missing tags");
        }
        return info;
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/webp.js
var require_webp = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/webp.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.WEBP = void 0;
    var utils_1 = require_utils();
    function calculateExtended(input) {
      return {
        height: 1 + (0, utils_1.readUInt24LE)(input, 7),
        width: 1 + (0, utils_1.readUInt24LE)(input, 4)
      };
    }
    function calculateLossless(input) {
      return {
        height: 1 + ((input[4] & 15) << 10 | input[3] << 2 | (input[2] & 192) >> 6),
        width: 1 + ((input[2] & 63) << 8 | input[1])
      };
    }
    function calculateLossy(input) {
      return {
        height: (0, utils_1.readInt16LE)(input, 8) & 16383,
        width: (0, utils_1.readInt16LE)(input, 6) & 16383
      };
    }
    exports2.WEBP = {
      validate(input) {
        const riffHeader = "RIFF" === (0, utils_1.toUTF8String)(input, 0, 4);
        const webpHeader = "WEBP" === (0, utils_1.toUTF8String)(input, 8, 12);
        const vp8Header = "VP8" === (0, utils_1.toUTF8String)(input, 12, 15);
        return riffHeader && webpHeader && vp8Header;
      },
      calculate(_input) {
        const chunkHeader = (0, utils_1.toUTF8String)(_input, 12, 16);
        const input = _input.slice(20, 30);
        if (chunkHeader === "VP8X") {
          const extendedHeader = input[0];
          const validStart = (extendedHeader & 192) === 0;
          const validEnd = (extendedHeader & 1) === 0;
          if (validStart && validEnd) {
            return calculateExtended(input);
          }
          throw new TypeError("Invalid WebP");
        }
        if (chunkHeader === "VP8 " && input[0] !== 47) {
          return calculateLossy(input);
        }
        const signature = (0, utils_1.toHexString)(input, 3, 6);
        if (chunkHeader === "VP8L" && signature !== "9d012a") {
          return calculateLossless(input);
        }
        throw new TypeError("Invalid WebP");
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/index.js
var require_types = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/types/index.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.types = exports2.typeHandlers = void 0;
    var bmp_1 = require_bmp();
    var cur_1 = require_cur();
    var dds_1 = require_dds();
    var gif_1 = require_gif();
    var heif_1 = require_heif();
    var icns_1 = require_icns();
    var ico_1 = require_ico();
    var j2c_1 = require_j2c();
    var jp2_1 = require_jp2();
    var jpg_1 = require_jpg();
    var jxl_1 = require_jxl();
    var jxl_stream_1 = require_jxl_stream();
    var ktx_1 = require_ktx();
    var png_1 = require_png();
    var pnm_1 = require_pnm();
    var psd_1 = require_psd();
    var svg_1 = require_svg();
    var tga_1 = require_tga();
    var tiff_1 = require_tiff();
    var webp_1 = require_webp();
    exports2.typeHandlers = /* @__PURE__ */ new Map([
      ["bmp", bmp_1.BMP],
      ["cur", cur_1.CUR],
      ["dds", dds_1.DDS],
      ["gif", gif_1.GIF],
      ["heif", heif_1.HEIF],
      ["icns", icns_1.ICNS],
      ["ico", ico_1.ICO],
      ["j2c", j2c_1.J2C],
      ["jp2", jp2_1.JP2],
      ["jpg", jpg_1.JPG],
      ["jxl", jxl_1.JXL],
      ["jxl-stream", jxl_stream_1.JXLStream],
      ["ktx", ktx_1.KTX],
      ["png", png_1.PNG],
      ["pnm", pnm_1.PNM],
      ["psd", psd_1.PSD],
      ["svg", svg_1.SVG],
      ["tga", tga_1.TGA],
      ["tiff", tiff_1.TIFF],
      ["webp", webp_1.WEBP]
    ]);
    exports2.types = Array.from(exports2.typeHandlers.keys());
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/detector.js
var require_detector = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/detector.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.detector = detector;
    var index_1 = require_types();
    var firstBytes = /* @__PURE__ */ new Map([
      [0, "heif"],
      [56, "psd"],
      [66, "bmp"],
      [68, "dds"],
      [71, "gif"],
      [73, "tiff"],
      [77, "tiff"],
      [82, "webp"],
      [105, "icns"],
      [137, "png"],
      [255, "jpg"]
    ]);
    function detector(input) {
      const byte = input[0];
      const type = firstBytes.get(byte);
      if (type && index_1.typeHandlers.get(type)?.validate(input)) {
        return type;
      }
      return index_1.types.find((type2) => index_1.typeHandlers.get(type2)?.validate(input));
    }
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/lookup.js
var require_lookup = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/lookup.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.disableTypes = void 0;
    exports2.imageSize = imageSize;
    var detector_1 = require_detector();
    var index_1 = require_types();
    var globalOptions = {
      disabledTypes: []
    };
    function imageSize(input) {
      const type = (0, detector_1.detector)(input);
      if (typeof type !== "undefined") {
        if (globalOptions.disabledTypes.indexOf(type) > -1) {
          throw new TypeError(`disabled file type: ${type}`);
        }
        const size = index_1.typeHandlers.get(type)?.calculate(input);
        if (size !== void 0) {
          size.type = size.type ?? type;
          if (size.images && size.images.length > 1) {
            const largestImage = size.images.reduce((largest, current) => {
              return current.width * current.height > largest.width * largest.height ? current : largest;
            }, size.images[0]);
            size.width = largestImage.width;
            size.height = largestImage.height;
          }
          return size;
        }
      }
      throw new TypeError(`unsupported file type: ${type}`);
    }
    var disableTypes = (types) => {
      globalOptions.disabledTypes = types;
    };
    exports2.disableTypes = disableTypes;
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/index.js
var require_cjs = __commonJS({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/cjs/index.js"(exports2) {
    "use strict";
    Object.defineProperty(exports2, "__esModule", { value: true });
    exports2.types = exports2.default = exports2.imageSize = exports2.disableTypes = void 0;
    var lookup_1 = require_lookup();
    Object.defineProperty(exports2, "disableTypes", { enumerable: true, get: function() {
      return lookup_1.disableTypes;
    } });
    Object.defineProperty(exports2, "imageSize", { enumerable: true, get: function() {
      return lookup_1.imageSize;
    } });
    Object.defineProperty(exports2, "default", { enumerable: true, get: function() {
      return lookup_1.imageSize;
    } });
    var types_1 = require_types();
    Object.defineProperty(exports2, "types", { enumerable: true, get: function() {
      return types_1.types;
    } });
  }
});

// <stdin>
module.exports = require_cjs().imageSize;
