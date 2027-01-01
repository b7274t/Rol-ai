/* A title DLL for Peer Pressure sideloading: xsdk's src/xsdk_plugin.ld, but on the 64 KB pages titles use. */
OUTPUT_FORMAT("elf32-powerpc")
OUTPUT_ARCH(powerpc:common)
ENTRY(DllMain)

SECTIONS
{
	/* elf2xex puts the PE headers in the first 4 KB of the first page. */
	. = 0x8B000000 + 0x1000;
	.rdata : { *(.rodata .rodata.* .gnu.linkonce.r.*) *(.sdata2 .sdata2.* .sbss2 .sbss2.*) }
	. = ALIGN(0x10000);
	.text : { *(.text.xsdk_thunk_*) *(.text .text.*) }
	. = ALIGN(0x10000);
	.data : { *(.data .data.* .gnu.linkonce.d.*) *(.sdata .sdata.*) }
	.bss : { *(.sbss .sbss.* .bss .bss.* COMMON) }
	.xsdk.imports 0 : { KEEP(*(.xsdk.imports)) }
	/DISCARD/ : { *(.comment .note.* .gnu.attributes .eh_frame) }
}
