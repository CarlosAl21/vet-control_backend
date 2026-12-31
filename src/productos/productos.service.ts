import { Injectable, NotFoundException, InternalServerErrorException, ForbiddenException } from '@nestjs/common';
import { CreateProductoDto } from './dto/create-producto.dto';
import { UpdateProductoDto } from './dto/update-producto.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Equal, Repository } from 'typeorm';
import { Producto } from './entities/producto.entity';

@Injectable()
export class ProductosService {
  constructor(@InjectRepository(Producto) private productoRepository: Repository<Producto>) {
    console.log('Servicios de productos inicializados');
  }
  async create(createProductoDto: CreateProductoDto, empresaId: string | null) {
    try {
      if (!empresaId) {
        throw new ForbiddenException('El usuario no pertenece a ninguna empresa');
      }
      // The tenant always comes from the JWT; any body id_empresa is discarded.
      const { id_empresa, ...rest } = createProductoDto as CreateProductoDto & { id_empresa?: unknown };
      const nuevoProducto = this.productoRepository.create({
        ...rest,
        id_empresa: { id_empresa: empresaId },
      });
      return await this.productoRepository.save(nuevoProducto);
    } catch (error) {
      console.error('Error al crear el producto', error);
      if (error instanceof ForbiddenException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al crear el producto');
    }
  }

  findAll(empresaId: string | null) {
    return this.productoRepository.find({
      where: { id_empresa: Equal(empresaId) },
      relations: ['id_subcategoria', 'id_empresa'],
    });
  }

  async findOne(id: string, empresaId: string | null) {
    try {
      // Equal() keeps the tenant filter even when empresaId is null (no rows -> 404).
      const producto = await this.productoRepository.findOne({
        where: { id_producto: id, id_empresa: Equal(empresaId) },
        relations: ['id_subcategoria', 'id_empresa'],
      });
      if (!producto) {
        throw new NotFoundException('Producto no encontrado');
      }
      return producto;
    } catch (error) {
      console.error('Error al buscar el producto', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al buscar el producto');
    }
  }

  async update(id: string, updateProductoDto: UpdateProductoDto, empresaId: string | null) {
    try {
      const producto = await this.productoRepository.findOne({
        where: { id_producto: id, id_empresa: Equal(empresaId) },
      });
      if (!producto) {
        throw new NotFoundException('Producto no encontrado');
      }
      // The tenant always comes from the JWT; any body id_empresa is discarded.
      const { id_empresa, ...rest } = updateProductoDto as UpdateProductoDto & { id_empresa?: unknown };
      this.productoRepository.merge(producto, rest);
      return await this.productoRepository.save(producto);
    } catch (error) {
      console.error('Error al actualizar el producto', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al actualizar el producto');
    }
  }

  async remove(id: string, empresaId: string | null) {
    try {
      const producto = await this.productoRepository.findOne({
        where: { id_producto: id, id_empresa: Equal(empresaId) },
      });
      if (!producto) {
        throw new NotFoundException('Producto no encontrado');
      }
      return await this.productoRepository.remove(producto);
    } catch (error) {
      console.error('Error al eliminar el producto', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al eliminar el producto');
    }
  }
}
